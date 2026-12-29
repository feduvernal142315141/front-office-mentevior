import { mergeAttributes, Node } from "@tiptap/core"
import type { DOMOutputSpec } from "@tiptap/pm/model"
import { ReactNodeViewRenderer } from "@tiptap/react"
import { ImageNodeView } from "../menus/ImageNodeView"
import { imageGeometry, needsBox, normalizeAngle } from "../core/image-geometry"
import { isSafeLinkUrl } from "../core/url"

export type ImageAlign = "left" | "center" | "right"
/** "none" = the image is its own block; left/right = text flows around it */
export type ImageWrap = "none" | "left" | "right"
export type ImageFrame = "border" | "rounded" | "shadow"

export interface FigureImageAttrs {
  src: string
  alt: string
  title: string | null
  /** Width of the image's box as a % of the text column, so it adapts to any screen */
  width: number
  align: ImageAlign
  wrap: ImageWrap
  /**
   * Free position of an in-line image: its left edge as a % of the text column, set by dragging.
   * null = placed by align. align still holds the nearest of left / center / right.
   */
  offset: number | null
  caption: string
  /** Natural width / height of the file, measured on insert */
  naturalRatio: number | null
  /** Width / height it is shown with, when cropped or reshaped; null = natural */
  displayRatio: number | null
  /** Degrees, -180..180 */
  rotate: number
  flipX: boolean
  flipY: boolean
  frame: ImageFrame[]
  /** Optional link the image opens */
  href: string | null
  /** Set while the file is uploading: the node shows a local preview and its progress */
  uploadId: string | null
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    figureImage: {
      insertImage: (attrs: Partial<FigureImageAttrs> & { src: string }) => ReturnType
      updateImage: (attrs: Partial<FigureImageAttrs>) => ReturnType
      /** Back to the original look: size, rotation, flip, crop and frame */
      resetImage: () => ReturnType
    }
  }
}

export const clampWidth = (value: unknown) => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? Math.min(100, Math.max(5, n)) : 100
}

const positiveNumber = (value: string | null): number | null => {
  const n = Number(value)
  return value && Number.isFinite(n) && n > 0 ? Math.round(n * 10000) / 10000 : null
}

const FRAMES: ImageFrame[] = ["border", "rounded", "shadow"]

/** The left offset an in-line image is drawn with: within the column, or none */
export function imageOffset(attrs: Pick<FigureImageAttrs, "offset" | "width" | "wrap">): number | null {
  if (attrs.wrap !== "none" || attrs.offset === null || attrs.offset === undefined) return null
  const n = Number(attrs.offset)
  if (!Number.isFinite(n)) return null
  return Math.round(Math.min(Math.max(n, 0), 100 - clampWidth(attrs.width)) * 10) / 10
}

const percent = (value: string | undefined): number | null => {
  const match = /^(-?\d+(?:\.\d+)?)%$/.exec((value ?? "").trim())
  return match ? Number(match[1]) : null
}

/** Attributes read from a stored <figure> (or a plain pasted <img>) */
function readFigure(figure: HTMLElement | null, img: HTMLImageElement): Partial<FigureImageAttrs> | false {
  const src = img.getAttribute("src") ?? ""
  if (!src || src.startsWith("data:")) return false
  const get = (name: string) => figure?.getAttribute(name) ?? null
  const align = get("data-align")
  const wrap = get("data-wrap")
  const flip = get("data-flip") ?? ""
  const link = img.closest("a")?.getAttribute("href") ?? null
  return {
    src,
    alt: img.getAttribute("alt") ?? "",
    title: img.getAttribute("title"),
    width: clampWidth(get("data-width") ?? parseFloat(figure?.style.width || "100")),
    align: align === "left" || align === "right" ? align : "center",
    wrap: wrap === "left" || wrap === "right" ? wrap : "none",
    offset: wrap === "left" || wrap === "right" ? null : percent(figure?.style.marginLeft),
    caption: figure?.querySelector("figcaption")?.textContent ?? "",
    naturalRatio: positiveNumber(get("data-natural")),
    displayRatio: positiveNumber(get("data-ratio")),
    rotate: normalizeAngle(Number(get("data-rotate")) || 0),
    flipX: flip.includes("x"),
    flipY: flip.includes("y"),
    frame: (get("data-frame") ?? "").split(/\s+/).filter((f): f is ImageFrame => (FRAMES as string[]).includes(f)),
    href: link && isSafeLinkUrl(link) ? link : null,
  }
}

/**
 * The stored markup. Plain images flow at their own height; rotated, flipped or cropped ones
 * sit in a box whose ratio is the rotated bounding box, so text around them never overlaps.
 * Everything needed to draw it is in data-* attributes and a few strictly-checked styles.
 */
export function renderFigure(attrs: FigureImageAttrs, extra: Record<string, unknown> = {}): DOMOutputSpec {
  const geometry = imageGeometry(attrs)
  const flip = `${attrs.flipX ? "x" : ""}${attrs.flipY ? "y" : ""}`
  const offset = imageOffset(attrs)
  const figure = mergeAttributes(
    {
      "data-type": "image",
      "data-align": attrs.align,
      "data-width": String(attrs.width),
      style: offset === null ? `width: ${attrs.width}%` : `width: ${attrs.width}%; margin-left: ${offset}%`,
      ...(attrs.wrap !== "none" ? { "data-wrap": attrs.wrap } : {}),
      ...(attrs.naturalRatio ? { "data-natural": String(attrs.naturalRatio) } : {}),
      ...(attrs.displayRatio ? { "data-ratio": String(attrs.displayRatio) } : {}),
      ...(normalizeAngle(attrs.rotate) !== 0 ? { "data-rotate": String(normalizeAngle(attrs.rotate)) } : {}),
      ...(flip ? { "data-flip": flip } : {}),
      ...(attrs.frame.length ? { "data-frame": attrs.frame.join(" ") } : {}),
    },
    extra,
  )
  const imgAttrs = { src: attrs.src, alt: attrs.alt, ...(attrs.title ? { title: attrs.title } : {}) }
  const boxed = needsBox(attrs) && geometry.boxRatio !== null
  const image: DOMOutputSpec = boxed
    ? [
        "div",
        { "data-rte-box": "", style: `aspect-ratio: ${geometry.boxRatio}` },
        [
          "img",
          {
            ...imgAttrs,
            style: `width: ${Math.round(geometry.imageScale * 10000) / 100}%; aspect-ratio: ${geometry.imageRatio}; transform: ${geometry.transform}`,
          },
        ],
      ]
    : ["img", { ...imgAttrs, ...(geometry.flowTransform ? { style: `transform: ${geometry.flowTransform}` } : {}) }]
  const linked: DOMOutputSpec = attrs.href
    ? ["a", { href: attrs.href, target: "_blank", rel: "noopener noreferrer nofollow" }, image]
    : image
  return attrs.caption ? ["figure", figure, linked, ["figcaption", {}, attrs.caption]] : ["figure", figure, linked]
}

const DEFAULT_LOOK: Partial<FigureImageAttrs> = {
  width: 100,
  align: "center",
  wrap: "none",
  displayRatio: null,
  rotate: 0,
  flipX: false,
  flipY: false,
  frame: [],
}

/**
 * Block image stored as <figure data-type="image"> with alt text, caption, link, size,
 * position, text wrapping, rotation, flip, crop and frame. Base64 sources are never accepted.
 */
export const FigureImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    // Parsed as a whole by the parse rules below; rendered as a whole by renderFigure
    const plain = (fallback: unknown) => ({ default: fallback, rendered: false })
    return {
      src: plain(""),
      alt: plain(""),
      title: plain(null),
      width: plain(100),
      align: plain("center"),
      wrap: plain("none"),
      offset: plain(null),
      caption: plain(""),
      naturalRatio: plain(null),
      displayRatio: plain(null),
      rotate: plain(0),
      flipX: plain(false),
      flipY: plain(false),
      frame: plain([]),
      href: plain(null),
      uploadId: plain(null),
    }
  },

  parseHTML() {
    return [
      {
        tag: 'figure[data-type="image"]',
        getAttrs: (element) => {
          const img = element.querySelector("img")
          return img ? readFigure(element, img) : false
        },
      },
      {
        tag: "img[src]",
        getAttrs: (element) => readFigure(null, element as HTMLImageElement),
      },
    ]
  },

  renderHTML({ node }) {
    return renderFigure(node.attrs as FigureImageAttrs)
  },

  addCommands() {
    return {
      insertImage:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { ...attrs, width: clampWidth(attrs.width ?? 100) } }),
      updateImage:
        (attrs) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, attrs.width === undefined ? attrs : { ...attrs, width: clampWidth(attrs.width) }),
      resetImage:
        () =>
        ({ commands }) =>
          commands.updateAttributes(this.name, DEFAULT_LOOK),
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageNodeView, {
      // Caption, alt and handles manage their own events
      stopEvent: ({ event }) => (event.target as HTMLElement | null)?.closest?.("[data-rte-caption],[data-rte-handle]") != null,
    })
  },
})
