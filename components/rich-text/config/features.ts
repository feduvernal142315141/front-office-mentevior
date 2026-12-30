import type {
  RichTextFeature,
  RichTextFeatureOverrides,
  RichTextFeatureSet,
  RichTextImagePolicy,
  RichTextVariant,
} from "../types"

const COMPACT: RichTextFeature[] = [
  "bold",
  "italic",
  "underline",
  "strike",
  "bulletList",
  "orderedList",
  // Sin enlaces ni código: el equipo clínico no los usa (pedido 2026-12-12)
  "undoRedo",
  "clearFormatting",
  "counter",
]

/** Descriptions and notes: what a clinician actually uses, on one toolbar row */
const STANDARD: RichTextFeature[] = [
  ...COMPACT,
  "textColor",
  "highlight",
  "headings",
  "align",
  "blockquote",
  "image",
  "table",
  "bubbleMenu",
  // Long notes are easier to write without the rest of the form around
  "fullscreen",
]

const FULL: RichTextFeature[] = [
  ...STANDARD,
  "superscript",
  "subscript",
  "indent",
  "taskList",
  "horizontalRule",
  "fontFamily",
  "fontSize",
  "lineHeight",
  "paragraphSpacing",
  "searchReplace",
  "pastePlainText",
]

export const VARIANT_FEATURES: Record<RichTextVariant, readonly RichTextFeature[]> = {
  compact: COMPACT,
  standard: STANDARD,
  full: FULL,
}

/** The variant's preset plus the individual switches */
export function resolveFeatures(
  variant: RichTextVariant = "standard",
  overrides: RichTextFeatureOverrides = {},
): RichTextFeatureSet {
  const set = new Set<RichTextFeature>(VARIANT_FEATURES[variant])
  for (const [feature, enabled] of Object.entries(overrides) as [RichTextFeature, boolean][]) {
    if (enabled) set.add(feature)
    else set.delete(feature)
  }
  return set
}

export const VARIANT_HEIGHTS: Record<RichTextVariant, { min: number; max: number }> = {
  compact: { min: 96, max: 320 },
  standard: { min: 180, max: 560 },
  full: { min: 320, max: 900 },
}

export const DEFAULT_IMAGE_POLICY: RichTextImagePolicy = {
  accept: ["image/png", "image/jpeg", "image/webp", "image/gif"],
  maxSizeMB: 5,
}
