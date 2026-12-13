import type { ExpiringItem, ExpiringKind } from "@/lib/types/dashboard.types"

/**
 * Qué muestra el panel "Action Center" al abrirse: todo, o solo el grupo de la
 * fila en la que se hizo clic.
 *
 * - `kind`: vencimientos de un tipo (autorizaciones, credenciales…).
 * - `section`: pendientes que no vencen sino que esperan algo (documentos sin
 *   entregar, firmas).
 */
export type AttentionSection =
  | "client-documents"
  | "hr-documents"
  | "clinical-monthlies"
  | "monthly-supervisions"

export type AttentionFilter =
  | { type: "all" }
  | { type: "critical" }
  | { type: "kind"; kind: ExpiringKind }
  | { type: "section"; section: AttentionSection }

export const ALL_FILTER: AttentionFilter = { type: "all" }

export function isSameFilter(a: AttentionFilter, b: AttentionFilter): boolean {
  if (a.type !== b.type) return false
  if (a.type === "kind" && b.type === "kind") return a.kind === b.kind
  if (a.type === "section" && b.type === "section") return a.section === b.section
  return true
}

export function matchesFilter(item: ExpiringItem, filter: AttentionFilter): boolean {
  switch (filter.type) {
    case "critical":
      return item.severity === "critical"
    case "kind":
      return item.kind === filter.kind
    case "section":
      return false
    default:
      return true
  }
}

/** Si el panel muestra una sección con este filtro activo */
export function showsSection(filter: AttentionFilter, section: AttentionSection): boolean {
  return filter.type === "all" || (filter.type === "section" && filter.section === section)
}
