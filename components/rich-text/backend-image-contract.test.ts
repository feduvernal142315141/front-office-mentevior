// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { Editor } from "@tiptap/core"
import { buildExtensions } from "./extensions"
import { resolveFeatures } from "./config/features"
import { serializeEditor } from "./hooks/use-rich-text-editor"
import { richTextByteLength, RICH_TEXT_MAX_BYTES, toEditorHtml } from "./core/serialize"
import { sanitizeRichText } from "./core/sanitize"
import { uploadProgress } from "./core/image-upload"

/** Contrato de imágenes acordado con backend (POST /files/images, 2026-12-12) */
const SIGNED =
  "https://files.example.com/image?X-Amz-Signature=abc&X-Amz-Expires=3600#editor-image=0328b3ca-6954-4625-a639-a88b945d29e1"

const editors: Editor[] = []
afterEach(() => {
  while (editors.length) editors.pop()?.destroy()
})

function roundTrip(html: string): string {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: buildExtensions({
      features: resolveFeatures("full"),
      onImageFiles: null,
      shortcuts: { onLink: null, onSearch: null, onFullscreen: null },
    }),
    content: toEditorHtml(html),
  })
  editors.push(editor)
  return serializeEditor(editor)
}

function srcOf(html: string): string | null {
  const doc = new DOMParser().parseFromString(html, "text/html")
  return doc.querySelector("img")?.getAttribute("src") ?? null
}

describe("backend image contract", () => {
  it("keeps the signed URL with its query and #editor-image fragment through load and save", () => {
    const saved = roundTrip(`<p>a</p><img src="${SIGNED.replace(/&/g, "&amp;")}" alt="x">`)
    expect(srcOf(saved)).toBe(SIGNED)
    // A second edit/save cycle keeps it too
    expect(srcOf(roundTrip(saved))).toBe(SIGNED)
  })

  it("only accepts HTTPS images", () => {
    expect(sanitizeRichText('<img src="http://files.example.com/a.png">')).toBe("")
    expect(sanitizeRichText('<img src="data:image/png;base64,AAAA">')).toBe("")
    expect(srcOf(sanitizeRichText('<img src="https://files.example.com/a.png">'))).toBe("https://files.example.com/a.png")
  })

  it("measures the field in UTF-8 bytes against the 64 KiB limit", () => {
    expect(RICH_TEXT_MAX_BYTES).toBe(65536)
    expect(richTextByteLength("<p>ñ</p>")).toBe(9)
    expect(richTextByteLength(null)).toBe(0)
  })

  it("reports uploads in flight so forms can wait before saving", () => {
    expect(uploadProgress.count()).toBe(0)
    uploadProgress.set("u1", 10)
    expect(uploadProgress.count()).toBe(1)
    uploadProgress.set("u1", undefined)
    expect(uploadProgress.count()).toBe(0)
  })
})
