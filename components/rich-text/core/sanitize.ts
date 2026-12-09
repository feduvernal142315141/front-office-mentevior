import DOMPurify, { type Config, type DOMPurify as DOMPurifyInstance } from "dompurify"
import { IMAGE_PROTOCOLS, isSafeImageUrl, isSafeLinkUrl } from "./url"

/**
 * One explicit allowlist for everything the editor can produce. Stored content and pasted
 * content both go through it; anything outside it (scripts, iframes, event handlers,
 * javascript: URLs, base64 images, arbitrary CSS) is dropped.
 */
export const ALLOWED_TAGS = [
  "p", "br", "span", "strong", "b", "em", "i", "u", "s", "del", "strike", "sup", "sub", "mark", "code",
  "a", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "hr", "pre",
  "table", "colgroup", "col", "thead", "tbody", "tfoot", "tr", "th", "td",
  "figure", "figcaption", "img", "div", "label", "input",
]

export const ALLOWED_ATTRIBUTES = [
  "href", "target", "rel", "title", "src", "alt", "width", "height", "style",
  "colspan", "rowspan", "colwidth", "start", "type", "checked",
  "data-type", "data-checked", "data-align", "data-width", "data-caption", "data-border",
  // Images: position, wrapping, natural and display ratio, rotation, flip, frame, box
  "data-wrap", "data-natural", "data-ratio", "data-rotate", "data-flip", "data-frame", "data-rte-box",
]

/** CSS properties kept in `style`, each with the values it accepts */
const SAFE_LENGTH = /^-?\d+(\.\d+)?(px|em|rem|%)?$/
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\)|[a-z]+)$/i
const ALLOWED_STYLES: Record<string, RegExp> = {
  color: SAFE_COLOR,
  "background-color": SAFE_COLOR,
  "font-family": /^[\w\s,'"-]+$/,
  "font-size": SAFE_LENGTH,
  "font-weight": /^(normal|bold|bolder|lighter|[1-9]00)$/,
  "font-style": /^(normal|italic|oblique)$/,
  "text-decoration": /^[a-z\s-]+$/,
  "text-decoration-line": /^[a-z\s-]+$/,
  "text-align": /^(left|right|center|justify|start|end)$/,
  "vertical-align": /^(top|middle|bottom|baseline|super|sub)$/,
  "line-height": /^\d+(\.\d+)?(px|em|rem|%)?$/,
  "margin-left": SAFE_LENGTH,
  "margin-bottom": SAFE_LENGTH,
  "padding-left": SAFE_LENGTH,
  width: SAFE_LENGTH,
  "min-width": SAFE_LENGTH,
  // Images: only the exact shapes the editor writes (a ratio, centering + rotation + flip)
  // "1.5" or "1.5 / 1" (how browsers write it back)
  "aspect-ratio": /^\d+(\.\d+)?( \/ \d+(\.\d+)?)?$/,
  transform: /^(translate\(-50%, -50%\))?( ?rotate\(-?\d{1,3}(\.\d)?deg\))?( ?scale\(-?1, -?1\))?$/,
}

export function sanitizeStyle(style: string): string {
  return style
    .split(";")
    .map((rule) => {
      const index = rule.indexOf(":")
      if (index < 0) return null
      const property = rule.slice(0, index).trim().toLowerCase()
      const value = rule.slice(index + 1).trim().replace(/\s*!important$/i, "")
      const pattern = ALLOWED_STYLES[property]
      if (!pattern || !value || /url\(|expression|javascript:|[<>]/i.test(value)) return null
      return pattern.test(value) ? `${property}: ${value}` : null
    })
    .filter(Boolean)
    .join("; ")
}

const BASE_CONFIG: Config = {
  ALLOWED_TAGS,
  ALLOWED_ATTR: ALLOWED_ATTRIBUTES,
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  KEEP_CONTENT: true,
  FORBID_TAGS: ["style", "script", "iframe", "object", "embed", "form", "svg", "math", "template"],
}

let purifier: DOMPurifyInstance | null = null
let imageProtocols: readonly string[] = []

function getPurifier(): DOMPurifyInstance | null {
  if (typeof window === "undefined") return null
  if (purifier) return purifier
  const instance = DOMPurify(window)
  if (!instance.isSupported) return null

  instance.addHook("uponSanitizeAttribute", (node, data) => {
    const name = data.attrName
    if (name === "style") {
      data.attrValue = sanitizeStyle(data.attrValue)
      if (!data.attrValue) data.keepAttr = false
      return
    }
    // URLs are checked here against the editor's own protocol lists; once checked, DOMPurify's
    // generic URI rule must not override the decision (it would reject allowed blob: previews)
    if (name === "href") {
      const safe = node.nodeName === "A" && isSafeLinkUrl(data.attrValue)
      data.keepAttr = safe
      data.forceKeepAttr = safe || undefined
      return
    }
    if (name === "src") {
      const safe = node.nodeName === "IMG" && isSafeImageUrl(data.attrValue, imageProtocols)
      data.keepAttr = safe
      data.forceKeepAttr = safe || undefined
      return
    }
    if (name === "type" && node.nodeName === "INPUT") {
      data.keepAttr = data.attrValue === "checkbox"
    }
  })

  instance.addHook("afterSanitizeAttributes", (node) => {
    // Only checkboxes of task lists survive; they are never focusable form controls in stored content
    if (node.nodeName === "INPUT" && node.getAttribute("type") !== "checkbox") {
      node.remove()
      return
    }
    // An image without a safe source is nothing but a broken box
    if (node.nodeName === "IMG" && !node.getAttribute("src")) {
      node.remove()
      return
    }
    if (node.nodeName === "A") {
      if (node.getAttribute("target") === "_blank") node.setAttribute("rel", "noopener noreferrer nofollow")
      else node.removeAttribute("target")
    }
  })

  purifier = instance
  return purifier
}

/** Whether HTML can be sanitized here (false on the server) */
export function canSanitize(): boolean {
  return getPurifier() !== null
}

/**
 * Sanitizes stored or external HTML with the editor's allowlist.
 * `extraImageProtocols` lets a screen accept e.g. "blob:" previews; https/http are always allowed.
 * On the server (no DOM) it returns "" so nothing unsanitized is ever rendered.
 */
export function sanitizeRichText(html: string, options: { extraImageProtocols?: readonly string[] } = {}): string {
  const instance = getPurifier()
  if (!instance || !html) return ""
  imageProtocols = (options.extraImageProtocols ?? []).filter((p) => !(IMAGE_PROTOCOLS as readonly string[]).includes(p) && p !== "data:")
  try {
    return instance.sanitize(html, BASE_CONFIG) as string
  } finally {
    imageProtocols = []
  }
}

/**
 * Cleans HTML pasted from Word, Google Docs or web pages before the editor parses it:
 * removes Office markup and wrappers, then applies the same allowlist.
 */
export function cleanPastedHtml(html: string, options: { extraImageProtocols?: readonly string[] } = {}): string {
  const withoutOffice = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/?o:[^>]*>/gi, "")
    .replace(/<\/?(w|m|v):[^>]*>/gi, "")
    .replace(/<(meta|link|xml)[^>]*>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/\sclass="?Mso[^"\s>]*"?/gi, "")
    .replace(/mso-[a-z-]+:[^;"]+;?/gi, "")
  // Google Docs wraps the whole selection in <b id="docs-internal-guid-…" style="font-weight:normal">,
  // which would make everything bold
  const unwrapped = withoutOffice.replace(
    /<b\b[^>]*id="docs-internal-guid-[^"]*"[^>]*>([\s\S]*)<\/b>/i,
    "$1",
  )
  return sanitizeRichText(unwrapped, options)
}
