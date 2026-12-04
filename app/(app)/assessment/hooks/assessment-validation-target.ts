const VALIDATION_TOKEN_STOP_WORDS = new Set([
  "a", "an", "and", "are", "assessment", "at", "be", "cannot", "error", "failed",
  "field", "for", "id", "ids", "in", "is", "of", "or", "required", "save", "saving",
  "select", "shown", "the", "to", "validation", "when", "while", "catalog",
])

function validationTokens(value: string): string[] {
  return Array.from(new Set(
    value
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .map((token) => {
        if (token.endsWith("ies") && token.length > 4) return `${token.slice(0, -3)}y`
        if (token.endsWith("s") && token.length > 3) return token.slice(0, -1)
        return token
      })
      .filter((token) => token.length > 1 && !VALIDATION_TOKEN_STOP_WORDS.has(token)),
  ))
}

export interface ValidationFieldTarget {
  field: string
  label?: string
  filled?: boolean
}

export function findAssessmentValidationTarget(message: string, fields: ValidationFieldTarget[]): string | null {
  const required = /\brequired\b|cannot be empty|must not be empty/i.test(message)
  const available = fields.filter(field => !required || !field.filled)
  // POS appears in multiple sections. Resolve the section before fuzzy matching.
  if (/places? of services?|\bPOS\b/i.test(message)) {
    const prefix = /recommended services|billing codes?/i.test(message)
      ? "billing-code-pos-"
      : /assessment categories/i.test(message) ? "places-of-service-" : null
    const match = available.find(({ field }) => prefix
      ? field.startsWith(prefix)
      : field.startsWith("billing-code-pos-") || field.startsWith("places-of-service-"))
    return match?.field ?? null
  }
  const messageTokens = validationTokens(message)
  let bestMatch: { field: string; score: number } | null = null
  for (const { field, label } of available) {
    const score = validationTokens(`${field} ${label ?? ""}`)
      .reduce((total, token) => total + (messageTokens.includes(token) ? 1 : 0), 0)
    if (score > 0 && (!bestMatch || score > bestMatch.score)) bestMatch = { field, score }
  }
  return bestMatch?.field ?? null
}
