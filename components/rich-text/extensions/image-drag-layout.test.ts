// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { Editor } from "@tiptap/core"
import { buildExtensions } from "./index"
import { resolveFeatures } from "../config/features"
import { serializeEditor } from "../hooks/use-rich-text-editor"
import { toEditorHtml } from "../core/serialize"
import { imageOffset } from "./figure-image"
import { dropPlacement } from "./image-drag-layout"

const editors: Editor[] = []
afterEach(() => {
  while (editors.length) editors.pop()?.destroy()
})

function makeEditor(content: string) {
  const editor = new Editor({
    element: document.createElement("div"),
    extensions: buildExtensions({
      features: resolveFeatures("full"),
      onImageFiles: null,
      shortcuts: { onLink: null, onSearch: null, onFullscreen: null },
    }),
    content: toEditorHtml(content),
  })
  editors.push(editor)
  return editor
}

// Column of 500 px; an image 40% wide (200 px) has 60% of room to move in
const place = (leftPx: number, wrap: "none" | "left" | "right" = "none", width = 40) =>
  dropPlacement({ leftPx, columnWidth: 500, width, wrap })

describe("dragging an image across the column", () => {
  it("in line, it lands where it is dropped, as a % of the column", () => {
    expect(place(60)).toMatchObject({ wrap: "none", offset: 12, align: "left", label: "12% from left" })
    expect(place(260)).toMatchObject({ offset: 52, align: "right" })
    expect(place(120)).toMatchObject({ offset: 24, align: "center" })
  })

  it("snaps to the left edge, the center and the right edge", () => {
    expect(place(8)).toMatchObject({ align: "left", offset: null, left: 0, label: "Left" })
    expect(place(155)).toMatchObject({ align: "center", offset: null, left: 30, label: "Center" })
    expect(place(295)).toMatchObject({ align: "right", offset: null, left: 60, label: "Right" })
  })

  it("never leaves the column", () => {
    expect(place(-80)).toMatchObject({ align: "left", offset: null, left: 0 })
    expect(place(900)).toMatchObject({ align: "right", offset: null, left: 60 })
    expect(place(120, "none", 100)).toMatchObject({ align: "left", offset: null, left: 0 })
  })

  it("wrapped, it goes to the nearer side and the text flows on the other", () => {
    expect(place(60, "left")).toMatchObject({ align: "left", wrap: "left", offset: null, label: "Wrap left" })
    expect(place(260, "left")).toMatchObject({ align: "right", wrap: "right", offset: null, label: "Wrap right" })
  })
})

describe("free image position", () => {
  it("is drawn inside the column and only for in-line images", () => {
    expect(imageOffset({ offset: 20, width: 40, wrap: "none" })).toBe(20)
    expect(imageOffset({ offset: 80, width: 40, wrap: "none" })).toBe(60)
    expect(imageOffset({ offset: 20, width: 40, wrap: "left" })).toBeNull()
    expect(imageOffset({ offset: null, width: 40, wrap: "none" })).toBeNull()
  })

  it("survives save and reload as a % margin, next to the nearest alignment", () => {
    const html = '<figure data-type="image" data-align="center" data-width="40" style="width: 40%; margin-left: 27.5%"><img src="https://cdn.test/a.png" alt=""></figure>'
    const saved = serializeEditor(makeEditor(html))
    expect(saved).toContain("margin-left: 27.5%")
    expect(saved).toContain('data-align="center"')
    const again = serializeEditor(makeEditor(saved))
    expect(again).toBe(saved)
    expect(makeEditor(saved).getJSON().content?.[0]?.attrs?.offset).toBe(27.5)
  })

  it("a stored image without a margin keeps its alignment only", () => {
    const html = '<figure data-type="image" data-align="right" data-width="40" style="width: 40%"><img src="https://cdn.test/a.png" alt=""></figure>'
    const editor = makeEditor(html)
    expect(editor.getJSON().content?.[0]?.attrs?.offset).toBeNull()
    expect(serializeEditor(editor)).not.toContain("margin-left")
  })
})
