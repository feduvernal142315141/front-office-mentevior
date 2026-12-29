"use client"

import { useCallback, useRef, useState, useSyncExternalStore } from "react"
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react"
import { Link2, RotateCw } from "lucide-react"
import { cn } from "@/lib/utils"
import { uploadProgress } from "../core/image-upload"
import { imageGeometry, needsBox, normalizeAngle, snapAngle, widthAfterRotation } from "../core/image-geometry"
import { clampWidth, imageOffset, type FigureImageAttrs } from "../extensions/figure-image"

type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw"

const HANDLE_POSITION: Record<Handle, string> = {
  nw: "-left-1.5 -top-1.5 cursor-nwse-resize",
  n: "left-1/2 -top-1.5 -translate-x-1/2 cursor-ns-resize",
  ne: "-right-1.5 -top-1.5 cursor-nesw-resize",
  e: "-right-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize",
  se: "-right-1.5 -bottom-1.5 cursor-nwse-resize",
  s: "left-1/2 -bottom-1.5 -translate-x-1/2 cursor-ns-resize",
  sw: "-left-1.5 -bottom-1.5 cursor-nesw-resize",
  w: "-left-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize",
}

const HANDLE_LABEL: Record<Handle, string> = {
  nw: "top-left corner",
  n: "top edge",
  ne: "top-right corner",
  e: "right edge",
  se: "bottom-right corner",
  s: "bottom edge",
  sw: "bottom-left corner",
  w: "left edge",
}

const CORNERS: Handle[] = ["nw", "ne", "se", "sw"]
const EDGES: Handle[] = ["n", "e", "s", "w"]
const MIN_RATIO = 0.2
const MAX_RATIO = 5

const clampRatio = (r: number) => Math.round(Math.min(MAX_RATIO, Math.max(MIN_RATIO, r)) * 10000) / 10000

/**
 * The image inside the editor. Corners scale it keeping its shape, edges reshape it (a crop),
 * the round handle on top rotates it. Changes preview live and are saved as one undo step.
 */
export function ImageNodeView({ node, updateAttributes, selected, editor }: NodeViewProps) {
  const attrs = node.attrs as FigureImageAttrs
  const [draft, setDraft] = useState<Partial<FigureImageAttrs> | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const draftRef = useRef<Partial<FigureImageAttrs> | null>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)

  const shown: FigureImageAttrs = { ...attrs, ...draft }
  const geometry = imageGeometry(shown)
  const offset = imageOffset(shown)
  const boxed = needsBox(shown) && geometry.boxRatio !== null
  const editable = editor.isEditable
  const uploading = !!attrs.uploadId
  const active = selected && editable && !uploading
  const quarterTurn = Math.abs(normalizeAngle(shown.rotate)) === 90
  const straight = normalizeAngle(shown.rotate) % 90 === 0
  const percent = useSyncExternalStore(
    uploadProgress.subscribe,
    () => (attrs.uploadId ? uploadProgress.get(attrs.uploadId) : undefined),
    () => undefined,
  )

  const preview = (next: Partial<FigureImageAttrs>, label: string) => {
    draftRef.current = { ...draftRef.current, ...next }
    setDraft(draftRef.current)
    setHint(label)
  }

  const commit = () => {
    if (draftRef.current) updateAttributes(draftRef.current)
    draftRef.current = null
    setDraft(null)
    setHint(null)
  }

  /** Width of the text column the % refers to */
  const columnWidth = useCallback(() => {
    const root = editor.view.dom as HTMLElement
    const style = getComputedStyle(root)
    return root.clientWidth - parseFloat(style.paddingLeft || "0") - parseFloat(style.paddingRight || "0")
  }, [editor])

  const knownNaturalRatio = () => {
    if (attrs.naturalRatio) return attrs.naturalRatio
    const img = imgRef.current
    return img && img.naturalWidth && img.naturalHeight ? Math.round((img.naturalWidth / img.naturalHeight) * 10000) / 10000 : null
  }

  const startDrag = (event: React.PointerEvent<HTMLElement>, handle: Handle | "rotate") => {
    event.preventDefault()
    event.stopPropagation()
    const frame = frameRef.current
    if (!frame) return
    const rect = frame.getBoundingClientRect()
    const column = columnWidth() || rect.width
    const natural = knownNaturalRatio()
    const startX = event.clientX
    const startY = event.clientY
    // A centered block grows on both sides; a floated or side-aligned one grows on one
    const factor = attrs.wrap === "none" && attrs.align === "center" ? 2 : 1
    const target = event.currentTarget
    // The handle keeps the focus, so arrow keys keep resizing/rotating after a click
    target.focus({ preventScroll: true })
    target.setPointerCapture(event.pointerId)

    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - startX
      const dy = e.clientY - startY
      if (handle === "rotate") {
        const cx = rect.left + rect.width / 2
        const cy = rect.top + rect.height / 2
        const angle = snapAngle((Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90, e.shiftKey)
        const width = widthAfterRotation({ ...attrs, naturalRatio: natural }, angle)
        preview({ rotate: angle, naturalRatio: natural, width }, `${angle}°`)
        return
      }
      const signX = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0
      const signY = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0
      if (CORNERS.includes(handle)) {
        // Corners keep the shape: the larger movement wins
        const byX = rect.width + dx * signX * factor
        const byY = (rect.height + dy * signY * factor) * (rect.width / rect.height)
        const width = clampWidth(((Math.abs(byX - rect.width) >= Math.abs(byY - rect.width) ? byX : byY) / column) * 100)
        preview({ width }, `${width}%`)
        return
      }
      if (!natural && !attrs.displayRatio) return
      if (signX !== 0) {
        // Side edges: wider or narrower at the same height
        const boxW = Math.max(24, rect.width + dx * signX * factor)
        const ratio = clampRatio(quarterTurn ? rect.height / boxW : boxW / rect.height)
        const width = clampWidth((boxW / column) * 100)
        preview({ width, displayRatio: ratio, naturalRatio: natural }, `${width}% · ${ratio.toFixed(2)}:1`)
      } else {
        // Top/bottom edges: taller or shorter at the same width
        const boxH = Math.max(24, rect.height + dy * signY)
        const ratio = clampRatio(quarterTurn ? boxH / rect.width : rect.width / boxH)
        preview({ displayRatio: ratio, naturalRatio: natural }, `${ratio.toFixed(2)}:1`)
      }
    }
    const onUp = () => {
      target.removeEventListener("pointermove", onMove)
      target.removeEventListener("pointerup", onUp)
      target.removeEventListener("pointercancel", onUp)
      commit()
    }
    target.addEventListener("pointermove", onMove)
    target.addEventListener("pointerup", onUp)
    target.addEventListener("pointercancel", onUp)
  }

  const onHandleKey = (e: React.KeyboardEvent, handle: Handle | "rotate") => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0
    if (!delta) return
    e.preventDefault()
    if (handle === "rotate") {
      const rotate = normalizeAngle(attrs.rotate + delta * 15)
      const naturalRatio = knownNaturalRatio()
      updateAttributes({ rotate, naturalRatio, width: widthAfterRotation({ ...attrs, naturalRatio }, rotate) })
    }
    else updateAttributes({ width: clampWidth(attrs.width + delta * 5) })
  }

  const imgClass = cn("select-none", uploading && "opacity-60")

  return (
    <NodeViewWrapper
      as="figure"
      data-type="image"
      data-align={shown.align}
      data-wrap={shown.wrap !== "none" ? shown.wrap : undefined}
      data-frame={shown.frame.length ? shown.frame.join(" ") : undefined}
      className="rte-figure"
      style={{ width: `${shown.width}%`, ...(offset !== null ? { marginLeft: `${offset}%` } : {}) }}
      data-drag-handle
    >
      <div
        ref={frameRef}
        className={cn("relative", active && "outline outline-2 outline-offset-2 outline-blue-500")}
      >
        {boxed ? (
          <div data-rte-box="" style={{ aspectRatio: String(geometry.boxRatio) }}>
            {/* User content at an arbitrary URL */}
            <img
              ref={imgRef}
              src={shown.src}
              alt={shown.alt}
              title={shown.title ?? undefined}
              draggable={false}
              className={imgClass}
              style={{
                width: `${geometry.imageScale * 100}%`,
                aspectRatio: String(geometry.imageRatio),
                transform: geometry.transform,
              }}
            />
          </div>
        ) : (
          <img
            ref={imgRef}
            src={shown.src}
            alt={shown.alt}
            title={shown.title ?? undefined}
            draggable={false}
            className={imgClass}
            style={geometry.flowTransform ? { transform: geometry.flowTransform } : undefined}
          />
        )}

        {shown.href && (
          <span
            className="pointer-events-none absolute left-2 top-2 inline-flex max-w-[70%] items-center gap-1 truncate rounded-md bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-medium text-white"
            title={shown.href}
          >
            <Link2 className="h-3 w-3 shrink-0" aria-hidden />
            <span className="truncate">{shown.href.replace(/^https?:\/\//, "")}</span>
          </span>
        )}

        {uploading && (
          <div className="absolute inset-x-0 bottom-0 bg-white/85 px-3 py-2 backdrop-blur-sm" role="status" aria-live="polite">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
              <span>Uploading…</span>
              {percent !== undefined && <span className="tabular-nums">{percent}%</span>}
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200">
              <div
                className={cn("h-full rounded-full bg-blue-600 transition-[width]", percent === undefined && "w-1/3 animate-pulse")}
                style={percent !== undefined ? { width: `${Math.max(4, percent)}%` } : undefined}
              />
            </div>
          </div>
        )}

        {active && (
          <>
            {[...CORNERS, ...(straight ? EDGES : [])].map((handle) => (
              <button
                key={handle}
                type="button"
                data-rte-handle
                aria-label={`Resize from the ${HANDLE_LABEL[handle]}${CORNERS.includes(handle) ? " (keeps the shape)" : " (reshapes)"}`}
                onPointerDown={(e) => startDrag(e, handle)}
                onKeyDown={(e) => onHandleKey(e, handle)}
                className={cn(
                  "absolute z-10 rounded-[3px] border-2 border-white bg-blue-600 shadow-md transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300",
                  CORNERS.includes(handle) ? "h-3 w-3" : handle === "n" || handle === "s" ? "h-2 w-5" : "h-5 w-2",
                  HANDLE_POSITION[handle],
                )}
              />
            ))}
            <span aria-hidden className="pointer-events-none absolute -top-6 left-1/2 h-5 w-px -translate-x-1/2 bg-blue-500" />
            <button
              type="button"
              data-rte-handle
              aria-label="Rotate (drag; Shift snaps to 15°; arrow keys rotate 15°)"
              onPointerDown={(e) => startDrag(e, "rotate")}
              onKeyDown={(e) => onHandleKey(e, "rotate")}
              className="absolute -top-9 left-1/2 z-10 flex h-6 w-6 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow-md active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
            >
              <RotateCw className="h-3 w-3" aria-hidden />
            </button>
            {(hint || draft) && (
              <span className="pointer-events-none absolute bottom-2 right-2 z-10 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                {hint ?? `${shown.width}%`}
              </span>
            )}
          </>
        )}
      </div>
      {editable && (selected || attrs.caption) ? (
        <input
          data-rte-caption
          value={attrs.caption}
          onChange={(e) => updateAttributes({ caption: e.target.value })}
          placeholder="Add a caption"
          aria-label="Image caption"
          className="mt-1.5 w-full bg-transparent text-center text-[13px] text-slate-500 placeholder:text-slate-400 focus:outline-none"
        />
      ) : attrs.caption ? (
        <figcaption>{attrs.caption}</figcaption>
      ) : null}
    </NodeViewWrapper>
  )
}
