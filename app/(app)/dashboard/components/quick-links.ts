import type { LucideIcon } from "lucide-react"
import { FileX2, NotebookPen, UserPlus } from "lucide-react"
import type { DashboardScope, DashboardSummary } from "@/lib/types/dashboard.types"
import type { DashboardLayout } from "../hooks/useDashboardLayout"

/**
 * Pendiente que se resuelve en otra pantalla: el Action Center muestra su conteo
 * y el panel de detalle lo lista con el mismo enlace.
 */
export interface QuickLink {
  key: string
  label: string
  icon: LucideIcon
  iconClass: string
  /** `undefined` = el dato todavía no llega del backend */
  count?: number
  href?: string
  /** Arriba (antes de los vencimientos) o al final de la lista */
  position: "top" | "bottom"
}

/**
 * Session Notes con solo las pendientes de firma, en el mismo alcance que el
 * dashboard: el KPI y `pagination.total` comparten regla y alcance (backend).
 */
export function notesPendingSignatureHref(scope: DashboardScope | null): string {
  return `/session-note?signature=pending&scope=${scope ?? "me"}`
}
export const DENIED_BATCH_CLAIMS_HREF = "/my-company/billing/denied-batch-claims"
export const NEW_APPLICANTS_HREF = "/applicants?status=unread"

/**
 * - Notas pendientes de firma (SCRUM-311 puntos 2 y 5): llevan al listado de
 *   Session Notes filtrado.
 * - Billing y Applicants (punto 12): solo en la vista Company y con el permiso
 *   de cada módulo, porque son de Company Configuration.
 */
export function buildQuickLinks(
  summary: DashboardSummary | null | undefined,
  layout: DashboardLayout,
  scope: DashboardScope | null,
): QuickLink[] {
  const links: QuickLink[] = [
    {
      key: "notes",
      label: "Notes pending signature",
      icon: NotebookPen,
      iconClass: "bg-violet-50 text-violet-600",
      count: summary?.kpis?.notesPendingSignature,
      href: layout.kpiHrefs.notesPendingSignature,
      position: "top",
    },
  ]

  if (scope !== "company") return links

  if (layout.canSeeDeniedBatchClaims) {
    links.push({
      key: "denied-batch-claims",
      label: "Denied batch claims",
      icon: FileX2,
      iconClass: "bg-rose-50 text-rose-600",
      count: summary?.actionCenter?.deniedBatchClaims,
      href: DENIED_BATCH_CLAIMS_HREF,
      position: "bottom",
    })
  }
  if (layout.canSeeApplicants) {
    links.push({
      key: "new-applicants",
      label: "New applicants",
      icon: UserPlus,
      iconClass: "bg-sky-50 text-sky-600",
      count: summary?.actionCenter?.newApplicants,
      href: NEW_APPLICANTS_HREF,
      position: "bottom",
    })
  }
  return links
}
