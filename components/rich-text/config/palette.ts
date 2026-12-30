/** Fonts offered in the font menu: system stacks, nothing to download */
export const FONT_FAMILIES: { label: string; value: string }[] = [
  { label: "Default", value: "" },
  { label: "Sans serif", value: "Inter, ui-sans-serif, system-ui, sans-serif" },
  { label: "Serif", value: "Georgia, 'Times New Roman', serif" },
  { label: "Monospace", value: "ui-monospace, SFMono-Regular, Menlo, monospace" },
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
]

export const FONT_SIZES = ["10px", "12px", "14px", "16px", "18px", "20px", "24px", "30px", "36px"]

export const LINE_HEIGHTS = [
  { label: "Single", value: "1.15" },
  { label: "1.5", value: "1.5" },
  { label: "Double", value: "2" },
]

export const PARAGRAPH_SPACINGS = [
  { label: "None", value: "0" },
  { label: "Small", value: "0.5em" },
  { label: "Medium", value: "1em" },
  { label: "Large", value: "1.75em" },
]

/** Text colors: readable on white, named for the tooltip */
export const TEXT_COLORS: { name: string; value: string }[] = [
  { name: "Slate", value: "#0f172a" },
  { name: "Gray", value: "#64748b" },
  { name: "Red", value: "#dc2626" },
  { name: "Orange", value: "#ea580c" },
  { name: "Amber", value: "#b45309" },
  { name: "Green", value: "#16a34a" },
  { name: "Teal", value: "#0d9488" },
  { name: "Blue", value: "#2563eb" },
  { name: "Indigo", value: "#4f46e5" },
  { name: "Purple", value: "#9333ea" },
  { name: "Pink", value: "#db2777" },
  { name: "Brown", value: "#78350f" },
]

/** Highlight and cell backgrounds: soft tints */
export const HIGHLIGHT_COLORS: { name: string; value: string }[] = [
  { name: "Yellow", value: "#fef08a" },
  { name: "Green", value: "#bbf7d0" },
  { name: "Blue", value: "#bfdbfe" },
  { name: "Purple", value: "#e9d5ff" },
  { name: "Pink", value: "#fbcfe8" },
  { name: "Red", value: "#fecaca" },
  { name: "Orange", value: "#fed7aa" },
  { name: "Gray", value: "#e2e8f0" },
]
