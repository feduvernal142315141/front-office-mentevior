import { sanitizeRichText } from "./sanitize"

const HTML_TAG = /<\/?(p|br|div|span|h[1-6]|ul|ol|li|table|thead|tbody|tr|td|th|strong|b|em|i|u|s|a|img|figure|blockquote|pre|code|hr|mark|sup|sub)\b[^>]*>/i

/** Whether a stored value is HTML from the editor, or legacy plain text */
export function looksLikeHtml(value: string): boolean {
  return HTML_TAG.test(value)
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c])
}

/**
 * Legacy plain text → HTML that looks like the old textarea: a blank line separates paragraphs,
 * a single line break stays a line break, extra blank lines are kept as empty paragraphs, and
 * special characters are escaped.
 */
export function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n?/g, "\n")
  if (!normalized.trim()) return ""
  const html: string[] = []
  const blocks = normalized.split(/(\n{2,})/)
  for (const block of blocks) {
    if (/^\n{2,}$/.test(block)) {
      // One blank line is the paragraph break itself; each extra one is an empty paragraph
      for (let i = 2; i < block.length; i++) html.push("<p></p>")
      continue
    }
    if (block.length === 0) continue
    html.push(`<p>${block.split("\n").map(escapeHtml).join("<br>")}</p>`)
  }
  return html.join("")
}

/** What the editor loads for a stored value: sanitized HTML, or legacy text as paragraphs */
export function toEditorHtml(value: string | null | undefined, options?: { extraImageProtocols?: readonly string[] }): string {
  if (!value) return ""
  return looksLikeHtml(value) ? sanitizeRichText(value, options) : plainTextToHtml(value)
}

/** Content that counts even without text */
const NON_TEXT_CONTENT = /<(img|hr|table)\b/i

/** True for "", "<p></p>", whitespace and empty paragraphs — what a required field must reject */
export function isRichTextEmpty(value: string | null | undefined): boolean {
  if (!value) return true
  if (!looksLikeHtml(value)) return value.trim().length === 0
  if (NON_TEXT_CONTENT.test(value)) return false
  const text = value
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;| /g, " ")
    .trim()
  return text.length === 0
}

const BLOCK_END = /<\/(p|h[1-6]|li|blockquote|pre|tr|figcaption|div)>|<br\s*\/?>/gi

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " }

/**
 * Readable text of a value: what counters, search, previews and plain-text consumers
 * (a backend PDF that doesn't render HTML yet) can use. Legacy text is returned as is.
 */
export function richTextToPlainText(value: string | null | undefined): string {
  if (!value) return ""
  if (!looksLikeHtml(value)) return value
  return value
    .replace(/<\/t[dh]>/gi, "\t")
    .replace(BLOCK_END, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\t\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** Backend limit per rich text field: 64 KiB of UTF-8 HTML, image URLs included */
export const RICH_TEXT_MAX_BYTES = 64 * 1024

/** UTF-8 size of the HTML that will be sent */
export function richTextByteLength(value: string | null | undefined): number {
  return value ? new TextEncoder().encode(value).length : 0
}

export function countWords(text: string): number {
  const words = text.trim().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)
  return words ? words.length : 0
}
