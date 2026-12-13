"use client"

import { useMemo } from "react"
import type { ExpiringKind } from "@/lib/types/dashboard.types"
import { usePermission } from "@/lib/hooks/use-permission"
import { PermissionModule } from "@/lib/utils/permissions-new"
import type { DashboardScope } from "@/lib/types/dashboard.types"
import { notesPendingSignatureHref } from "../components/quick-links"

/**
 * A dónde manda cada KPI al hacer click. `undefined` = el tile no navega, sea
 * porque el rol no puede entrar a esa pantalla —mandarlo a un "sin permiso" es
 * peor que no ofrecer el enlace— o porque el número no tiene un destino honesto.
 */
export interface KpiHrefs {
  scheduledSessions?: string
  completedSessions?: string
  activeClients?: string
  notesPendingSignature?: string
}

export interface DashboardLayout {
  showAuthorizationUtilization: boolean
  /** El Schedule usa el listado del calendario: sin permiso, no se monta */
  showSchedule: boolean
  /** Filas de firmas pendientes del Action Center (SCRUM-311 punto 7) */
  showClinicalMonthlies: boolean
  showMonthlySupervisions: boolean
  /** Filas de Company Configuration en la vista Company (SCRUM-311 punto 12) */
  canSeeDeniedBatchClaims: boolean
  canSeeApplicants: boolean
  /** Fila de KPIs reducida cuando el rol no tiene alcance sobre clientes */
  compactKpis: boolean
  /** Tipos de vencimiento que este rol puede ver */
  allowedExpiringKinds: ExpiringKind[]
  kpiHrefs: KpiHrefs
}

/**
 * Qué widgets se montan según el rol.
 *
 * La práctica de dashboards clínicos es clara: mezclar indicadores clínicos,
 * operativos y financieros en una sola vista genera sobrecarga cognitiva y
 * erosiona la confianza en la herramienta. Por eso la vista se compone.
 *
 * Se deriva de **permisos** y no de nombres de rol: los nombres cambian por
 * compañía, los permisos son el mecanismo real del sistema. Quien no tiene
 * alcance sobre clientes no ve utilización de autorizaciones ni cumplimiento
 * documental de clientes — ni le corresponde, ni es su trabajo.
 *
 * ⚠️ Esto es UX, no seguridad: el scope real por rol lo tiene que aplicar el
 * backend en el propio endpoint.
 */
export function useDashboardLayout(scope: DashboardScope | null): DashboardLayout {
  const permission = usePermission()

  return useMemo(() => {
    const canSeeClients = permission.view(PermissionModule.CLIENTS)
    const canSeeSchedule = permission.view(PermissionModule.SCHEDULE)

    const allowedExpiringKinds: ExpiringKind[] = []
    if (canSeeClients) {
      allowedExpiringKinds.push("PRIOR_AUTHORIZATION", "CLIENT_DOCUMENT")
    }
    // Credenciales y documentos de RRHH: propios o del equipo, siempre visibles.
    allowedExpiringKinds.push("CREDENTIAL", "HR_DOCUMENT")

    return {
      showAuthorizationUtilization: canSeeClients,
      showSchedule: canSeeSchedule,
      showClinicalMonthlies: permission.view(PermissionModule.CLINICAL_MONTHLY),
      showMonthlySupervisions: permission.view(PermissionModule.MONTHLY_SUPERVISIONS),
      canSeeDeniedBatchClaims: permission.view(PermissionModule.BILLED_CLAIMS),
      canSeeApplicants: permission.view(PermissionModule.APPLICANTS),
      compactKpis: !canSeeClients,
      allowedExpiringKinds,
      kpiHrefs: {
        scheduledSessions: canSeeSchedule ? "/schedules" : undefined,
        completedSessions: canSeeSchedule ? "/schedules" : undefined,
        activeClients: canSeeClients ? "/clients" : undefined,
        // Abre Session Notes con solo las notas sin firma (SCRUM-311 punto 2)
        notesPendingSignature: permission.view(PermissionModule.SESSION_NOTE)
          ? notesPendingSignatureHref(scope)
          : undefined,
      },
    }
  }, [permission, scope])
}
