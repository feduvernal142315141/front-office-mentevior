// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { Editor } from "@tiptap/core"
import { CellSelection } from "@tiptap/pm/tables"
import { buildExtensions } from "./extensions"
import { resolveFeatures } from "./config/features"
import { serializeEditor } from "./hooks/use-rich-text-editor"
import { insertImageFiles } from "./core/image-upload"
import { DEFAULT_IMAGE_POLICY } from "./config/features"
import { toEditorHtml } from "./core/serialize"
import { richTextSchema } from "./core/schema"
import type { RichTextVariant } from "./types"

const editors: Editor[] = []

function makeEditor(content = "", variant: RichTextVariant = "full", extra: { onImageFiles?: (files: File[]) => void } = {}) {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: buildExtensions({
      features: resolveFeatures(variant),
      onImageFiles: extra.onImageFiles ?? null,
      shortcuts: { onLink: null, onSearch: null, onFullscreen: null },
    }),
    content: toEditorHtml(content, { extraImageProtocols: ["blob:"] }),
  })
  editors.push(editor)
  return editor
}

afterEach(() => {
  while (editors.length) editors.pop()?.destroy()
})

const DOCUMENT = [
  "<h2>Plan</h2>",
  '<p style="text-align: center; margin-left: 2em; line-height: 2">Centered, indented, double spaced</p>',
  '<p><strong>b</strong> <em>i</em> <u>u</u> <s>s</s> x<sup>2</sup> H<sub>2</sub>O ',
  '<span style="color: #dc2626">red</span> <mark data-color="#bbf7d0" style="background-color: #bbf7d0; color: inherit">hl</mark> ',
  '<a target="_blank" rel="noopener noreferrer nofollow" href="https://mentevior.com">link</a></p>',
  '<ul data-type="taskList"><li data-checked="true" data-type="taskItem"><label><input type="checkbox" checked="checked"><span></span></label><div><p>done</p></div></li></ul>',
  '<table data-border="strong"><tbody><tr><th colspan="2"><p>Head</p></th></tr>',
  '<tr><td style="background-color: #fef08a; vertical-align: middle"><p>a</p></td><td><p>b</p></td></tr></tbody></table>',
  '<figure data-type="image" data-align="right" data-width="40" style="width: 40%"><img src="https://cdn.test/a.png" alt="Alt"><figcaption>Caption</figcaption></figure>',
].join("")

describe("persistence: save → reload keeps everything", () => {
  it("formatting, task lists, tables (merged, colored, borders) and images survive a round trip", () => {
    const first = serializeEditor(makeEditor(DOCUMENT))
    for (const piece of [
      "<h2>Plan</h2>",
      "text-align: center",
      "margin-left: 2em",
      "line-height: 2",
      "<strong>b</strong>",
      "<u>u</u>",
      "<sup>2</sup>",
      "<sub>2</sub>",
      /color: (#dc2626|rgb\(220, 38, 38\))/,
      /background-color: (#bbf7d0|rgb\(187, 247, 208\))/,
      // Links are not part of the editor: only their text survives
      "link</p>",
      'data-checked="true"',
      'data-border="strong"',
      'colspan="2"',
      /background-color: (#fef08a|rgb\(254, 240, 138\))/,
      "vertical-align: middle",
      'data-align="right"',
      'data-width="40"',
      'alt="Alt"',
      "<figcaption>Caption</figcaption>",
    ]) {
      if (typeof piece === "string") expect(first, piece).toContain(piece)
      else expect(first).toMatch(piece)
    }
    // Reloading the saved HTML gives exactly the same HTML: nothing drifts between saves
    const second = serializeEditor(makeEditor(first))
    expect(second).toBe(first)
  })

  it("an empty document is saved as an empty string", () => {
    expect(serializeEditor(makeEditor("<p></p><p> </p>"))).toBe("")
    expect(serializeEditor(makeEditor(""))).toBe("")
  })

  it("legacy plain text opens as paragraphs with its characters intact", () => {
    const html = serializeEditor(makeEditor("Line <1> & \"two\"\n\nAfter a blank line"))
    expect(html).toBe("<p>Line &lt;1&gt; &amp; \"two\"</p><p>After a blank line</p>")
  })

  it("a compact field can't hold tables or images, but keeps their text", () => {
    const html = serializeEditor(makeEditor(DOCUMENT, "compact"))
    expect(html).not.toMatch(/<table|<img|<figure|<h2/)
    expect(html).toContain("Head")
    expect(html).toContain("<strong>b</strong>")
  })
})

describe("tables", () => {
  it("insert, add rows and columns, merge and split cells, toggle headers, delete", () => {
    const editor = makeEditor("<p>x</p>")
    editor.chain().focus("end").insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run()
    expect(serializeEditor(editor).match(/<tr>/g)).toHaveLength(2)

    editor.commands.addRowAfter()
    editor.commands.addColumnAfter()
    let html = serializeEditor(editor)
    expect(html.match(/<tr>/g)).toHaveLength(3)
    expect(html.match(/<\/th>/g)).toHaveLength(3)

    // Select the first two cells of the second row and merge them
    const cells: number[] = []
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "tableCell") cells.push(pos)
      return true
    })
    editor.view.dispatch(editor.state.tr.setSelection(CellSelection.create(editor.state.doc, cells[0], cells[1])))
    expect(editor.commands.mergeCells()).toBe(true)
    expect(serializeEditor(editor)).toContain('colspan="2"')
    expect(editor.commands.splitCell()).toBe(true)
    expect(serializeEditor(editor)).not.toContain('colspan="2"')

    editor.commands.setCellAttribute("backgroundColor", "#bfdbfe")
    expect(serializeEditor(editor)).toMatch(/background-color: (#bfdbfe|rgb\(191, 219, 254\))/)
    editor.commands.toggleHeaderColumn()
    editor.commands.deleteTable()
    expect(serializeEditor(editor)).not.toContain("<table")
  })
})

describe("editing", () => {
  it("undo and redo", () => {
    const editor = makeEditor("<p>Hello</p>")
    editor.chain().focus("end").insertContent(" world").run()
    expect(editor.getText()).toBe("Hello world")
    editor.commands.undo()
    expect(editor.getText()).toBe("Hello")
    editor.commands.redo()
    expect(editor.getText()).toBe("Hello world")
  })

  it("indent, line spacing and paragraph spacing are stored on the paragraph", () => {
    const editor = makeEditor("<p>Para</p>")
    editor.chain().focus().indent().indent().setLineHeight("1.5").setParagraphSpacing("1em").run()
    expect(serializeEditor(editor)).toMatch(/^<p style="margin-left: 4em; line-height: 1.5; margin-bottom: 1em;?">Para<\/p>$/)
    editor.commands.outdent()
    expect(serializeEditor(editor)).toContain("margin-left: 2em")
  })

  it("find matches across formatting and replace all in one undo step", () => {
    const editor = makeEditor("<p>Hel<strong>lo</strong> hello HELLO</p>")
    editor.commands.setSearchTerm("hello")
    expect(editor.storage.searchReplace.matches).toHaveLength(3)
    editor.commands.setSearchCaseSensitive(true)
    expect(editor.storage.searchReplace.matches).toHaveLength(1)
    editor.commands.setSearchCaseSensitive(false)
    editor.commands.replaceAllMatches("bye")
    expect(editor.getText()).toBe("bye bye bye")
    editor.commands.undo()
    expect(editor.getText()).toBe("Hello hello HELLO")
  })

  it("keeps only the text of links and code (both tools were removed)", () => {
    const editor = makeEditor('<p><a href="https://mentevior.com">x</a> <code>y</code></p><pre><code>z</code></pre>')
    const html = serializeEditor(editor)
    expect(html).not.toMatch(/<a\b|<code|<pre/)
    expect(editor.getText()).toContain("x")
    expect(editor.getText()).toContain("z")
  })
})

describe("images", () => {
  const file = (name: string, type = "image/png", size = 1000) => new File([new Uint8Array(size)], name, { type })

  it("never accepts base64 images, even pasted as HTML", () => {
    const editor = makeEditor('<p>a</p><img src="data:image/png;base64,AAAA">')
    expect(serializeEditor(editor)).toBe("<p>a</p>")
  })

  it("uploads through the adapter and swaps the local preview for the returned URL", async () => {
    globalThis.URL.createObjectURL = vi.fn(() => "blob:http://localhost/preview")
    globalThis.URL.revokeObjectURL = vi.fn()
    const editor = makeEditor("<p>text</p>")
    let midway = ""
    await insertImageFiles(editor, [file("chart-q4.png")], {
      uploader: async (_f, { onProgress }) => {
        onProgress?.(50)
        // While uploading, the preview is never saved
        midway = serializeEditor(editor)
        return { src: "https://files.test/chart.png" }
      },
      policy: DEFAULT_IMAGE_POLICY,
      onError: () => {},
    })
    expect(midway).not.toContain("blob:")
    const html = serializeEditor(editor)
    expect(html).toContain('src="https://files.test/chart.png"')
    expect(html).toContain('alt="chart q4"')
  })

  it("an image inserted with the cursor inside a word goes after the paragraph, never splitting it", async () => {
    globalThis.URL.createObjectURL = vi.fn(() => "blob:http://localhost/preview")
    globalThis.URL.revokeObjectURL = vi.fn()
    const editor = makeEditor("<p>document</p><p>next</p>")
    editor.commands.setTextSelection(5)
    await insertImageFiles(editor, [file("a.png")], {
      uploader: async () => ({ src: "https://files.test/a.png" }),
      policy: DEFAULT_IMAGE_POLICY,
      onError: () => {},
    })
    expect(serializeEditor(editor)).toMatch(/^<p>document<\/p><figure[^>]*><img src="https:\/\/files.test\/a.png"[^>]*><\/figure><p>next<\/p>$/)
  })

  it("with an image selected, a new image goes after it and a failed upload never takes it away", async () => {
    globalThis.URL.createObjectURL = vi.fn(() => "blob:http://localhost/preview")
    globalThis.URL.revokeObjectURL = vi.fn()
    const editor = makeEditor('<p>a</p><figure data-type="image"><img src="https://files.test/keep.png" alt="keep"></figure><p>b</p>')
    editor.commands.setNodeSelection(3)
    expect(editor.state.selection.constructor.name).toBe("NodeSelection")
    await insertImageFiles(editor, [file("new.png")], {
      uploader: async () => {
        throw new Error("down")
      },
      policy: DEFAULT_IMAGE_POLICY,
      onError: () => {},
    })
    expect(serializeEditor(editor)).toContain("keep.png")
    editor.commands.setNodeSelection(3)
    await insertImageFiles(editor, [file("new.png")], {
      uploader: async () => ({ src: "https://files.test/new.png" }),
      policy: DEFAULT_IMAGE_POLICY,
      onError: () => {},
    })
    const html = serializeEditor(editor)
    expect(html.indexOf("keep.png")).toBeGreaterThan(-1)
    expect(html.indexOf("new.png")).toBeGreaterThan(html.indexOf("keep.png"))
  })

  it("a failed upload removes the preview and reports it; wrong type and size are refused", async () => {
    globalThis.URL.createObjectURL = vi.fn(() => "blob:http://localhost/preview")
    globalThis.URL.revokeObjectURL = vi.fn()
    const editor = makeEditor("<p>text</p>")
    const errors: string[] = []
    await insertImageFiles(editor, [file("a.png"), file("doc.pdf", "application/pdf"), file("huge.png", "image/png", 6 * 1024 * 1024)], {
      uploader: async () => {
        throw new Error("Network down")
      },
      policy: DEFAULT_IMAGE_POLICY,
      onError: (m) => errors.push(m),
    })
    expect(serializeEditor(editor)).toBe("<p>text</p>")
    expect(errors).toEqual([
      'Couldn\'t upload "a.png". Network down',
      '"doc.pdf" isn\'t a supported image. Use PNG, JPEG, WEBP, GIF.',
      '"huge.png" is larger than 5 MB.',
    ])
  })
})

describe("form validation", () => {
  it("required and length count the text, not the markup", () => {
    const schema = richTextSchema({ required: true, maxLength: 10 })
    expect(schema.safeParse("<p></p>").success).toBe(false)
    expect(schema.safeParse(null).success).toBe(false)
    expect(schema.safeParse('<p><strong style="color: red">0123456789</strong></p>').success).toBe(true)
    expect(schema.safeParse("<p>01234567890</p>").success).toBe(false)
    expect(richTextSchema().safeParse(undefined).success).toBe(true)
  })
})

import { imageGeometry, normalizeAngle, snapAngle, widthAfterRotation } from "./core/image-geometry"

describe("image editing", () => {
  it("rotation, flip, crop, position, frame and link survive save → reload", () => {
    const editor = makeEditor('<p>a</p><figure data-type="image"><img src="https://files.test/x.png" alt="x"></figure>')
    editor.commands.setNodeSelection(3)
    editor.commands.updateImage({
      width: 40,
      wrap: "right",
      align: "right",
      naturalRatio: 1.5,
      displayRatio: 1,
      rotate: 30,
      flipX: true,
      frame: ["rounded", "shadow"],
      href: "https://mentevior.com",
      caption: "Cap",
    })
    const first = serializeEditor(editor)
    for (const piece of [
      'data-wrap="right"',
      'data-width="40"',
      'data-natural="1.5"',
      'data-ratio="1"',
      'data-rotate="30"',
      'data-flip="x"',
      'data-frame="rounded shadow"',
      'href="https://mentevior.com"',
      "data-rte-box",
      "rotate(30deg)",
      "scale(-1, 1)",
      "<figcaption>Cap</figcaption>",
    ]) {
      expect(first, piece).toContain(piece)
    }
    expect(serializeEditor(makeEditor(first))).toBe(first)
  })

  it("reset brings back the original look but keeps the picture, alt and caption", () => {
    const editor = makeEditor('<figure data-type="image" data-rotate="90" data-flip="xy" data-ratio="1" data-width="30" data-frame="border"><img src="https://files.test/x.png" alt="keep"><figcaption>c</figcaption></figure>')
    editor.commands.setNodeSelection(0)
    editor.commands.resetImage()
    const html = serializeEditor(editor)
    expect(html).not.toMatch(/data-rotate|data-flip|data-ratio|data-frame/)
    expect(html).toContain('data-width="100"')
    expect(html).toContain('alt="keep"')
    expect(html).toContain("<figcaption>c</figcaption>")
  })

  it("the box always fits the rotated image", () => {
    expect(imageGeometry({ naturalRatio: 2, displayRatio: null, rotate: 0, flipX: false, flipY: false })).toMatchObject({ boxRatio: 2, imageScale: 1 })
    // A 2:1 image turned 90° stands in a 1:2 box, and fills its height
    expect(imageGeometry({ naturalRatio: 2, displayRatio: null, rotate: 90, flipX: false, flipY: false })).toMatchObject({ boxRatio: 0.5, imageScale: 2 })
    const g45 = imageGeometry({ naturalRatio: 1, displayRatio: null, rotate: 45, flipX: false, flipY: false })
    expect(g45.boxRatio).toBe(1)
    expect(g45.imageScale).toBeCloseTo(0.7071, 3)
    expect(imageGeometry({ naturalRatio: null, displayRatio: null, rotate: 0, flipX: true, flipY: false })).toMatchObject({
      boxRatio: null,
      flowTransform: "scale(-1, 1)",
    })
  })

  it("rotating keeps the picture's own size: the space it takes grows around it", () => {
    const base = { naturalRatio: 1, displayRatio: null, rotate: 0, flipX: false, flipY: false, width: 40 }
    // A square turned 45° needs √2 more room to stay the same size
    expect(widthAfterRotation(base, 45)).toBe(57)
    expect(widthAfterRotation({ ...base, rotate: 45, width: 57 }, 0)).toBe(40)
    // A 2:1 picture turned 90° stands half as wide
    expect(widthAfterRotation({ ...base, naturalRatio: 2 }, 90)).toBe(20)
    expect(widthAfterRotation({ ...base, width: 90 }, 45)).toBe(100)
  })

  it("angles normalize and snap to right angles", () => {
    expect(normalizeAngle(270)).toBe(-90)
    expect(normalizeAngle(-190)).toBe(170)
    expect(snapAngle(87)).toBe(90)
    expect(snapAngle(80)).toBe(80)
    expect(snapAngle(52, true)).toBe(45)
  })
})
