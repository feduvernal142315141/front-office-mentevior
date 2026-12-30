/** Protocols a link may use. Anything else (javascript:, data:, vbscript:, file:) is rejected */
export const LINK_PROTOCOLS = ["http:", "https:", "mailto:", "tel:"] as const

/**
 * Protocols an image may load from by default. Only HTTPS: backend rejects http:, blob:, data:
 * and base64 images when the HTML is saved.
 */
export const IMAGE_PROTOCOLS = ["https:"] as const

function parse(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

/**
 * Turns what the user typed into a link URL, or null when it isn't a safe one.
 * "mentevior.com" → "https://mentevior.com"; "user@mail.com" → "mailto:user@mail.com".
 */
export function normalizeLinkUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw || /\s/.test(raw)) return null
  if (/^[^@\s/:]+@[^@\s/]+\.[a-z]{2,}$/i.test(raw)) return `mailto:${raw}`
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw)
  const candidate = hasScheme ? raw : `https://${raw}`
  const url = parse(candidate)
  if (!url || !(LINK_PROTOCOLS as readonly string[]).includes(url.protocol)) return null
  if ((url.protocol === "http:" || url.protocol === "https:") && !/\.[a-z]{2,}$|^localhost$/i.test(url.hostname)) {
    return null
  }
  return url.toString()
}

export function isSafeLinkUrl(value: string): boolean {
  const url = parse(value.trim())
  return !!url && (LINK_PROTOCOLS as readonly string[]).includes(url.protocol)
}

export function isSafeImageUrl(value: string, extraProtocols: readonly string[] = []): boolean {
  const url = parse(value.trim())
  if (!url) return false
  return [...IMAGE_PROTOCOLS, ...extraProtocols].includes(url.protocol)
}
