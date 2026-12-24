import { Extension } from "@tiptap/core"
import type { Node as PMNode, Slice } from "@tiptap/pm/model"
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state"
import type { EditorView } from "@tiptap/pm/view"
import type { ImageAlign, ImageWrap } from "./figure-image"

/** Within this many % of a preset (left edge, center, right edge) a dropped image snaps to it */
export const SNAP_PERCENT = 2.5

export interface DropPlacementInput {
  /** Where the image's left edge would land, in px from the text column's left edge */
  leftPx: number
  columnWidth: number
  /** Image width as a % of the column */
  width: number
  wrap: ImageWrap
}

export interface DropPlacement {
  align: ImageAlign
  wrap: ImageWrap
  /** Left edge as a % of the column; null when it sits on a preset */
  offset: number | null
  /** Left edge as a % of the column, as drawn (for the guide) */
  left: number
  label: string
}

const ALIGN_LABEL: Record<ImageAlign, string> = { left: "Left", center: "Center", right: "Right" }

/**
 * Where a dragged image lands across the column. In line it can go anywhere, snapping to the
 * left edge, the center and the right edge; wrapped (text around) it goes to the nearer side.
 * align always holds the nearest preset, so places that only read align (the PDF) stay close.
 */
export function dropPlacement({ leftPx, columnWidth, width, wrap }: DropPlacementInput): DropPlacement {
  const w = Math.min(Math.max(width, 0), 100)
  const room = 100 - w
  const raw = columnWidth > 0 ? (leftPx / columnWidth) * 100 : room / 2
  const left = Math.min(Math.max(raw, 0), room)
  const center = left + w / 2

  if (wrap !== "none") {
    const side: "left" | "right" = center < 50 ? "left" : "right"
    return { align: side, wrap: side, offset: null, left: side === "left" ? 0 : room, label: side === "left" ? "Wrap left" : "Wrap right" }
  }

  const presets: [ImageAlign, number][] = [["left", 0], ["center", room / 2], ["right", room]]
  const snapped = presets.find(([, at]) => Math.abs(left - at) <= SNAP_PERCENT)
  if (snapped) return { align: snapped[0], wrap: "none", offset: null, left: snapped[1], label: ALIGN_LABEL[snapped[0]] }

  const align: ImageAlign = center < 100 / 3 ? "left" : center > 200 / 3 ? "right" : "center"
  const offset = Math.round(left * 10) / 10
  return { align, wrap: "none", offset, left: offset, label: `${Math.round(offset)}% from left` }
}

const draggedImage = (slice: Slice | undefined | null): PMNode | null => {
  const node = slice?.content.childCount === 1 ? slice.content.firstChild : null
  return node?.type.name === "image" ? node : null
}

/** The text column of the editor: its box without padding */
function textColumn(view: EditorView) {
  const rect = view.dom.getBoundingClientRect()
  const style = getComputedStyle(view.dom)
  const left = rect.left + (parseFloat(style.paddingLeft) || 0)
  const width = rect.width - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)
  return { rect, left, width }
}

/** Guide drawn over the column while an image is dragged: a band where the image will land */
class DropGuide {
  private root: HTMLDivElement | null = null
  private band: HTMLDivElement | null = null
  private label: HTMLSpanElement | null = null

  show(view: EditorView, placement: DropPlacement, width: number) {
    if (!this.root) this.build()
    const { rect, left, width: columnWidth } = textColumn(view)
    const top = Math.max(rect.top, 0)
    const bottom = Math.min(rect.bottom, window.innerHeight)
    Object.assign(this.root!.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${columnWidth}px`,
      height: `${Math.max(bottom - top, 0)}px`,
    })
    Object.assign(this.band!.style, { left: `${placement.left}%`, width: `${Math.min(width, 100)}%` })
    this.band!.toggleAttribute("data-snapped", placement.offset === null)
    this.label!.textContent = placement.label
  }

  hide() {
    this.root?.remove()
    this.root = this.band = this.label = null
  }

  private build() {
    const root = document.createElement("div")
    root.className = "rte-drop-guide"
    root.setAttribute("aria-hidden", "true")
    const band = document.createElement("div")
    band.className = "rte-drop-guide-band"
    const label = document.createElement("span")
    band.appendChild(label)
    root.appendChild(band)
    // On the body, so no transformed ancestor (fullscreen, dialogs) shifts a fixed box
    document.body.appendChild(root)
    this.root = root
    this.band = band
    this.label = label
  }
}

/** Largest side of the preview that follows the pointer while an image is dragged */
const DRAG_PREVIEW_MAX = 240

/**
 * The preview the browser shows while dragging: only the picture, as it looks (crop, rotation,
 * frame), at thumbnail size. Without it the browser copies the whole block, with its white
 * space, caption and handles.
 */
function setImageDragPreview(event: DragEvent, figure: HTMLElement) {
  const frame = figure.querySelector<HTMLElement>(":scope > div")
  const img = figure.querySelector("img")
  if (!event.dataTransfer || !frame || !img) return
  const rect = frame.getBoundingClientRect()
  if (!(rect.width > 0 && rect.height > 0)) return
  const scale = Math.min(1, DRAG_PREVIEW_MAX / Math.max(rect.width, rect.height))

  const picture = frame.cloneNode(true) as HTMLElement
  picture.className = "relative"
  // Keep the image itself; drop handles, link badge and upload progress
  Array.from(picture.children).forEach((child) => {
    if (!(child instanceof HTMLImageElement) && !child.hasAttribute("data-rte-box")) child.remove()
  })
  const thumb = document.createElement("figure")
  thumb.dataset.type = "image"
  if (figure.dataset.frame) thumb.dataset.frame = figure.dataset.frame
  thumb.style.cssText = `width:${Math.round(rect.width * scale)}px;margin:0;float:none`
  thumb.appendChild(picture)

  // Inside .rte-content so the image rules apply; off screen, removed once the browser has it
  const holder = document.createElement("div")
  holder.className = "rte-content"
  holder.style.cssText = "position:fixed;top:-10000px;left:-10000px;min-height:0;padding:0;pointer-events:none"
  holder.appendChild(thumb)
  document.body.appendChild(holder)
  const x = Math.min(Math.max((event.clientX - rect.left) * scale, 0), rect.width * scale)
  const y = Math.min(Math.max((event.clientY - rect.top) * scale, 0), rect.height * scale)
  event.dataTransfer.setDragImage(thumb, x, y)
  window.setTimeout(() => holder.remove(), 0)
}

const imageDragLayoutKey = new PluginKey("imageDragLayout")

/**
 * Moving an image by dragging also sets where it sits across the column: in line it goes where
 * it is dropped (snapping to left, center and right), wrapped it goes to the nearer side. The
 * position is a % of the column, so it holds on every screen, in the viewer and in the PDFs;
 * vertically it still sits between blocks (the blue drop line shows where).
 */
export const ImageDragLayout = Extension.create({
  name: "imageDragLayout",

  addProseMirrorPlugins() {
    const guide = new DropGuide()
    /** Where the pointer holds the image, in px from its left edge (set on dragstart) */
    let grabX = 0
    let pending: DropPlacement | null = null

    const placementFor = (view: EditorView, event: DragEvent, image: PMNode) => {
      const { left, width } = textColumn(view)
      return dropPlacement({
        leftPx: event.clientX - grabX - left,
        columnWidth: width,
        width: Number(image.attrs.width) || 100,
        wrap: image.attrs.wrap as ImageWrap,
      })
    }

    return [
      new Plugin({
        key: imageDragLayoutKey,
        view: () => ({ destroy: () => guide.hide() }),
        props: {
          handleDOMEvents: {
            dragstart: (view, event) => {
              // The browser starts the drag on the node view's wrapper, which holds the figure
              const target = event.target as Element | null
              const selector = 'figure[data-type="image"]'
              const figure = target?.closest?.<HTMLElement>(selector) ?? target?.querySelector?.<HTMLElement>(selector)
              if (!figure || !view.dom.contains(figure)) return false
              const box = (figure.querySelector<HTMLElement>(":scope > div") ?? figure).getBoundingClientRect()
              grabX = Math.min(Math.max(event.clientX - box.left, 0), box.width)
              // Tiptap sets a copy of the whole block later in this same event (from React, at the
              // root); a listener on window runs after it, so the image preview is the one kept
              window.addEventListener(
                "dragstart",
                (late) => {
                  if (late === event) setImageDragPreview(event, figure)
                },
                { once: true },
              )
              return false
            },
            dragover: (view, event) => {
              const image = view.dragging?.move ? draggedImage(view.dragging.slice) : null
              if (image) guide.show(view, placementFor(view, event, image), Number(image.attrs.width) || 100)
              return false
            },
            dragleave: (view, event) => {
              const next = event.relatedTarget as globalThis.Node | null
              if (!next || !view.dom.contains(next)) guide.hide()
              return false
            },
            dragend: () => {
              guide.hide()
              pending = null
              return false
            },
          },
          handleDrop: (view, event, slice, moved) => {
            guide.hide()
            const image = moved ? draggedImage(slice) : null
            pending = image ? placementFor(view, event, image) : null
            return false
          },
        },
        appendTransaction: (transactions, _oldState, newState) => {
          if (pending === null || !transactions.some((tr) => tr.getMeta("uiEvent") === "drop")) return null
          const { align, wrap, offset } = pending
          pending = null
          const { selection } = newState
          if (!(selection instanceof NodeSelection) || selection.node.type.name !== "image") return null
          const tr = newState.tr.setNodeMarkup(selection.from, undefined, { ...selection.node.attrs, align, wrap, offset })
          // Keep the image selected, so its menu stays open after the drop
          return tr.setSelection(NodeSelection.create(tr.doc, selection.from))
        },
      }),
    ]
  },
})
