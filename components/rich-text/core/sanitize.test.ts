// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { cleanPastedHtml, sanitizeRichText, sanitizeStyle } from "./sanitize"
import {
  isRichTextEmpty,
  looksLikeHtml,
  plainTextToHtml,
  richTextToPlainText,
  toEditorHtml,
  countWords,
} from "./serialize"
import { normalizeLinkUrl } from "./url"

describe("sanitizeRichText — XSS", () => {
  it("drops scripts, event handlers, iframes and dangerous URLs", () => {
    const dirty =
      '<p onclick="alert(1)">Hi<script>alert(1)</script></p>' +
      '<img src="x" onerror="alert(1)">' +
      '<iframe src="https://evil.test"></iframe>' +
      '<a href="javascript:alert(1)">bad</a>' +
      '<a href="  JaVaScRiPt:alert(1)">bad2</a>' +
      '<svg><script>alert(1)</script></svg>' +
      '<style>body{display:none}</style>'
    const clean = sanitizeRichText(dirty)
    expect(clean).not.toMatch(/script|onerror|onclick|iframe|javascript|svg|style>/i)
    expect(clean).toContain("<p>Hi</p>")
    expect(clean).toContain("<a>bad</a>")
  })

  it("never keeps base64 images, keeps https ones, blob only when allowed", () => {
    expect(sanitizeRichText('<img src="data:image/png;base64,AAAA">')).toBe("")
    expect(sanitizeRichText('<img src="https://cdn.test/a.png" alt="A">')).toBe('<img src="https://cdn.test/a.png" alt="A">')
    expect(sanitizeRichText('<img src="blob:http://localhost/1">')).toBe("")
    expect(sanitizeRichText('<img src="blob:http://localhost/1">', { extraImageProtocols: ["blob:"] })).toContain("blob:")
    expect(sanitizeRichText('<img src="data:image/png;base64,AA">', { extraImageProtocols: ["data:"] })).toBe("")
  })

  it("keeps only allowed CSS with safe values", () => {
    expect(sanitizeStyle("color: red; position: fixed; background-image: url(x); font-size: 14px")).toBe(
      "color: red; font-size: 14px",
    )
    expect(sanitizeStyle("color: expression(alert(1))")).toBe("")
    const clean = sanitizeRichText('<p style="text-align: center; z-index: 9999">x</p>')
    expect(clean).toBe('<p style="text-align: center">x</p>')
  })

  it("links opening in a new tab can't reach the opener", () => {
    expect(sanitizeRichText('<a href="https://a.test" target="_blank">a</a>')).toBe(
      '<a href="https://a.test" target="_blank" rel="noopener noreferrer nofollow">a</a>',
    )
  })

  it("keeps the editor's own structure: tables, task lists, figures", () => {
    const html =
      '<table data-border="light"><tbody><tr><td colspan="2" style="background-color: #fef08a; vertical-align: middle">x</td></tr></tbody></table>' +
      '<ul data-type="taskList"><li data-checked="true"><label><input type="checkbox" checked="checked"></label><div><p>Done</p></div></li></ul>' +
      '<figure data-type="image" data-align="center" data-width="50"><img src="https://a.test/x.png" alt="x"><figcaption>Cap</figcaption></figure>'
    const clean = sanitizeRichText(html)
    expect(clean).toContain('colspan="2"')
    expect(clean).toContain("background-color: #fef08a")
    expect(clean).toContain('data-checked="true"')
    expect(clean).toContain('<input type="checkbox" checked="checked">')
    expect(clean).toContain('data-align="center"')
    expect(clean).toContain("<figcaption>Cap</figcaption>")
    expect(sanitizeRichText('<input type="text" value="x">')).toBe("")
  })
})

describe("image styles", () => {
  it("keeps only the exact transforms and ratios the editor writes", () => {
    expect(sanitizeStyle("transform: translate(-50%, -50%) rotate(-30.5deg) scale(-1, 1)")).toBe(
      "transform: translate(-50%, -50%) rotate(-30.5deg) scale(-1, 1)",
    )
    expect(sanitizeStyle("transform: rotate(90deg)")).toBe("transform: rotate(90deg)")
    expect(sanitizeStyle("aspect-ratio: 1.3333")).toBe("aspect-ratio: 1.3333")
    expect(sanitizeStyle("aspect-ratio: 1.654 / 1")).toBe("aspect-ratio: 1.654 / 1")
    for (const bad of ["transform: translate(9999px, 0)", "transform: scale(50)", "transform: matrix(1,0,0,1,0,0)", "aspect-ratio: calc(1/0)"]) {
      expect(sanitizeStyle(bad), bad).toBe("")
    }
  })

  it("keeps the image figure attributes", () => {
    const html =
      '<figure data-type="image" data-wrap="left" data-rotate="45" data-flip="y" data-ratio="1" data-natural="1.5" data-frame="border">' +
      '<a href="https://a.test" target="_blank"><div data-rte-box="" style="aspect-ratio: 1"><img src="https://a.test/i.png" alt="i" style="width: 70.71%; aspect-ratio: 1; transform: translate(-50%, -50%) rotate(45deg) scale(1, -1)"></div></a></figure>'
    const clean = sanitizeRichText(html)
    for (const piece of ['data-wrap="left"', 'data-rotate="45"', 'data-flip="y"', 'data-frame="border"', "data-rte-box", "rotate(45deg)", 'href="https://a.test"']) {
      expect(clean, piece).toContain(piece)
    }
  })
})

describe("pasting from Word and Google Docs", () => {
  it("removes Office markup and keeps the formatting the editor supports", () => {
    const word =
      '<!--[if gte mso 9]><xml></xml><![endif]--><p class="MsoNormal" style="mso-margin-top-alt:auto;color:#dc2626">' +
      "Hello<o:p></o:p></p><style>p.MsoNormal{}</style>"
    expect(cleanPastedHtml(word)).toBe('<p style="color: #dc2626">Hello</p>')
  })

  it("unwraps the Google Docs bold wrapper", () => {
    const gdocs = '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-abc"><p><span style="font-weight:700">Bold</span> plain</p></b>'
    expect(cleanPastedHtml(gdocs)).toBe('<p><span style="font-weight: 700">Bold</span> plain</p>')
  })
})

describe("stored values", () => {
  it("reads legacy plain text with its line breaks and special characters", () => {
    expect(looksLikeHtml("Client <3 progress & goals\nLine 2")).toBe(false)
    expect(plainTextToHtml("a < b & c\n\nnew paragraph")).toBe("<p>a &lt; b &amp; c</p><p>new paragraph</p>")
    expect(plainTextToHtml("one\ntwo\n\n\nthree")).toBe("<p>one<br>two</p><p></p><p>three</p>")
    expect(toEditorHtml("Línea 1\r\nLínea 2")).toBe("<p>Línea 1<br>Línea 2</p>")
    expect(toEditorHtml("<p>Hi</p>")).toBe("<p>Hi</p>")
    expect(toEditorHtml(null)).toBe("")
  })

  it("knows when a document is empty", () => {
    for (const empty of [null, "", "   ", "<p></p>", "<p> </p><p>&nbsp;</p>", "<p><br></p>"]) {
      expect(isRichTextEmpty(empty)).toBe(true)
    }
    for (const filled of ["text", "<p>x</p>", '<img src="https://a.test/a.png">', "<hr>", "<table><tr><td></td></tr></table>"]) {
      expect(isRichTextEmpty(filled)).toBe(false)
    }
  })

  it("turns HTML back into readable text", () => {
    expect(richTextToPlainText("<h2>Title</h2><p>One &amp; two</p><ul><li>a</li><li>b</li></ul>")).toBe("Title\nOne & two\na\nb")
    expect(richTextToPlainText("legacy\ntext")).toBe("legacy\ntext")
    expect(countWords("Hello, world — it's 2026")).toBe(4)
  })
})

describe("link URLs", () => {
  it("accepts web, mail and phone links and rejects the rest", () => {
    expect(normalizeLinkUrl("mentevior.com")).toBe("https://mentevior.com/")
    expect(normalizeLinkUrl("https://mentevior.com/a?b=1")).toBe("https://mentevior.com/a?b=1")
    expect(normalizeLinkUrl("team@mentevior.com")).toBe("mailto:team@mentevior.com")
    expect(normalizeLinkUrl("tel:+13055550100")).toBe("tel:+13055550100")
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "not a url", "", "http://nodot"]) {
      expect(normalizeLinkUrl(bad)).toBeNull()
    }
  })
})
