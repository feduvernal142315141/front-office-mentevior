/**
 * Geometry of an edited image, shared by the editor's node view and the stored HTML, so a
 * rotated, flipped or cropped image looks the same while editing and when it's read.
 *
 * The figure holds a "box" (the bounding box of the image after rotation). Its width is the
 * figure width (a % of the text column) and its aspect ratio comes from the rotated image.
 * The image sits centered in the box, rotated and flipped with a transform, and cropped to its
 * display ratio with object-fit: cover.
 */

export const IMAGE_ASPECTS = [
  { value: null, label: "Original" },
  { value: 1, label: "Square 1:1" },
  { value: 4 / 3, label: "Landscape 4:3" },
  { value: 16 / 9, label: "Wide 16:9" },
  { value: 3 / 4, label: "Portrait 3:4" },
] as const

export interface ImageGeometryInput {
  /** Natural width / height of the file; null while unknown */
  naturalRatio: number | null
  /** Width / height the image is shown with (a crop); null = natural */
  displayRatio: number | null
  /** Degrees, -180..180 */
  rotate: number
  flipX: boolean
  flipY: boolean
}

export interface ImageGeometry {
  /** Box width / height; null = no known ratio, the image flows at its own height */
  boxRatio: number | null
  /** Image width as a fraction of the box width */
  imageScale: number
  /** Ratio the image is drawn with */
  imageRatio: number | null
  /** CSS transform of the image inside the box */
  transform: string
  /** Rotation/flip for an image in plain flow (no box): no centering translate */
  flowTransform: string | null
}

const round = (n: number, digits = 4) => Math.round(n * 10 ** digits) / 10 ** digits

/** -180 < angle ≤ 180, rounded to tenths */
export function normalizeAngle(angle: number): number {
  let a = ((angle % 360) + 360) % 360
  if (a > 180) a -= 360
  return Math.round(a * 10) / 10
}

/** Snaps to the right angles when close (or to 15° steps while Shift is held) */
export function snapAngle(angle: number, fine = false): number {
  const step = fine ? 15 : 90
  const nearest = Math.round(angle / step) * step
  return fine || Math.abs(angle - nearest) <= 5 ? normalizeAngle(nearest) : normalizeAngle(angle)
}

export function imageGeometry({ naturalRatio, displayRatio, rotate, flipX, flipY }: ImageGeometryInput): ImageGeometry {
  const ratio = displayRatio ?? naturalRatio
  const scaleX = flipX ? -1 : 1
  const scaleY = flipY ? -1 : 1
  const angle = normalizeAngle(rotate)
  const parts = ["translate(-50%, -50%)"]
  if (angle !== 0) parts.push(`rotate(${angle}deg)`)
  if (scaleX !== 1 || scaleY !== 1) parts.push(`scale(${scaleX}, ${scaleY})`)
  const transform = parts.join(" ")
  const flowTransform = parts.length > 1 ? parts.slice(1).join(" ") : null
  if (!ratio || !Number.isFinite(ratio) || ratio <= 0) {
    return { boxRatio: null, imageScale: 1, imageRatio: null, transform, flowTransform }
  }
  const rad = (angle * Math.PI) / 180
  const c = Math.abs(Math.cos(rad))
  const s = Math.abs(Math.sin(rad))
  const w = 1
  const h = 1 / ratio
  const boxW = w * c + h * s
  const boxH = w * s + h * c
  return { boxRatio: round(boxW / boxH), imageScale: round(w / boxW), imageRatio: round(ratio), transform, flowTransform }
}

/** True when the image needs the box layout (rotated, flipped or cropped) instead of plain flow */
export function needsBox(input: ImageGeometryInput): boolean {
  return normalizeAngle(input.rotate) !== 0 || input.flipX || input.flipY || input.displayRatio != null
}

/**
 * Width (% of the column) that keeps the picture itself the same size after a rotation:
 * the box grows or shrinks around it, like in a word processor. Capped at the column width.
 */
export function widthAfterRotation(input: ImageGeometryInput & { width: number }, nextRotate: number): number {
  const before = imageGeometry(input)
  const after = imageGeometry({ ...input, rotate: nextRotate })
  if (!before.boxRatio || !after.boxRatio) return input.width
  const width = (input.width * before.imageScale) / after.imageScale
  return Math.min(100, Math.max(5, Math.round(width)))
}
