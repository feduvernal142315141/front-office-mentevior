/**
 * Dashboard — contrato único
 *
 * Esta es la ÚNICA fuente de verdad de la forma del dato. El mock y el servicio
 * HTTP real se tipan los dos contra esto, así que si el contrato cambia, el mock
 * rompe al compilar y nos enteramos antes de producción.
 *
 * Toda sección es opcional a propósito: el backend va a entregar por partes, y
 * cada widget degrada solo sin tumbar el resto del dashboard.
 *
 * Ver `plans/dashboard.md`.
 */

export type Severity = "critical" | "serious" | "warning" | "good"

export type ExpiringKind =
  | "PRIOR_AUTHORIZATION"
  | "CREDENTIAL"
  | "CLIENT_DOCUMENT"
  | "HR_DOCUMENT"

export interface ExpiringItem {
  id: string
  kind: ExpiringKind
  /** Qué vence. Ej: "Prior Auth #A-1024" */
  title: string
  /** A quién le vence: cliente o miembro del staff */
  subject: string
  expirationDate: string
  /**
   * Lo calcula el backend a propósito: que el front reste fechas contra el reloj
   * del equipo es el mismo bug de desfase que se arregló en `auth.store.ts`.
   * Negativo = ya vencido.
   */
  daysRemaining: number
  severity: Severity
  /** A dónde ir para resolverlo */
  href?: string
  /** Dueño del vencimiento cuando es de staff (credencial, RRHH): arma el enlace si falta `href` */
  userId?: string
  /** Dueño del vencimiento cuando es de un cliente: arma el enlace si falta `href` */
  clientId?: string
}

/**
 * Documentos requeridos que todavía no se entregaron, agrupados por dueño (un
 * cliente o un miembro del staff). SCRUM-311 puntos 6 y 7.
 */
export interface PendingDocumentsGroup {
  /** UUID del cliente o del usuario dueño de los documentos */
  ownerId: string
  ownerName: string
  pendingCount: number
  /** Nombres de los documentos que faltan, para el detalle */
  documentNames?: string[]
  href?: string
}

export interface AuthorizationUtilizationItem {
  /** UUID de `authorization_billing_code`, NO del cliente */
  id: string
  /** UUID del cliente. Es de donde sale el enlace si `href` no viniera */
  clientId?: string
  clientName: string
  billingCode: string
  unitsAuthorized: number
  unitsUsed: number
  /** 0..100 */
  percentUsed: number
  endDate: string
  severity: Severity
  href?: string
}

export interface KpiValue {
  value: number
  /** Variación contra el período anterior */
  deltaPercent?: number
  deltaDirection?: "up" | "down" | "flat"
  /**
   * Decide el COLOR del delta. Sin esto verde/rojo mienten: subir es bueno en
   * sesiones y malo en notas pendientes.
   */
  higherIsBetter?: boolean
  /** Serie corta para el sparkline; 12 puntos */
  sparkline?: number[]
  /** Para KPIs que son un ratio contra un tope (unidades, reportes del mes) */
  target?: number
  /** Sufijo de presentación, ej. "%" */
  unit?: string
}

export interface TrendPoint {
  label: string
  sessions: number
}

export interface DocumentComplianceBreakdown {
  delivered: number
  pending: number
  nearExpiration: number
  expired: number
}

export interface ActionCenterSummary {
  total: number
  byKind: Partial<Record<ExpiringKind, number>>
  criticalCount: number
  /**
   * Documentos de cliente requeridos que todavía no se entregaron. NO es lo mismo
   * que `byKind.CLIENT_DOCUMENT` (esos son los que están por vencer).
   * Pendiente de backend: ver `docs/dashboard-rediseno-backend.md` §3.
   */
  clientDocumentsPending?: number
  /** Documentos de RRHH requeridos que todavía no se entregaron (SCRUM-311 punto 7) */
  hrDocumentsPending?: number
  /** Batch claims denegados. Solo en alcance Company y con permiso de Billing (punto 12) */
  deniedBatchClaims?: number
  /** Solicitudes de empleo sin leer. Solo en alcance Company y con permiso de Applicants (punto 12) */
  newApplicants?: number
}

export interface DashboardKpis {
  /**
   * Citas del rango pedido (`startDate`–`endDate`) que no están canceladas.
   * Pendiente de backend: ver `docs/dashboard-rediseno-backend.md` §2.
   */
  scheduledSessions?: KpiValue
  /** Citas del rango pedido en estado Completed. Pendiente de backend. */
  completedSessions?: KpiValue
  /** Clientes activos del alcance (no depende del rango). Pendiente de backend. */
  activeClients?: KpiValue
  /** @deprecated El rediseño usa `scheduledSessions` con el rango elegido. */
  sessionsThisWeek?: KpiValue
  /**
   * Cantidad acumulada hasta `generatedAt`, no un `KpiValue`: el backend dejó de
   * mandar serie semanal, así que no hay contra qué comparar ni qué dibujar.
   * Cuenta las notas del alcance cuya cita ya terminó y siguen sin firma del
   * caregiver. Ver el contrato del 2026-08-07.
   */
  notesPendingSignature?: number
  authorizationUsage?: KpiValue
  clinicalMonthlyThisMonth?: KpiValue
}

/**
 * Quién falta por firmar un documento de dos partes (SCRUM-311 puntos 7 y 11).
 * El documento le aparece a las dos partes: a quien debe firmar y a quien lo creó
 * y lo mandó a firmar, que necesita saber que sigue pendiente.
 */
export interface PendingSignatureParties {
  /** Nombres de quienes todavía no firmaron */
  pendingSigners?: string[]
  /** `true` si falta la firma del usuario logueado; `false` si espera la de otro */
  awaitingMySignature?: boolean
}

export interface MonthlySupervisionPendingSignature extends PendingSignatureParties {
  id: string
  clientId?: string
  clientName: string
  requestedReportDate?: string
  createAt?: string
}

export interface ClinicalMonthlyPendingSignature extends PendingSignatureParties {
  id: string
  clientId?: string
  clientName: string
  startMonthYear?: string
  createAt?: string
  /** @deprecated Usar coSignerName. */
  supervisorName?: string
  coSignerName?: string
}

/** Rango de fechas del dashboard, `yyyy-MM-dd`, ambos inclusive */
export interface DashboardPeriod {
  startDate: string
  endDate: string
}

export interface DashboardSummary {
  generatedAt: string
  /** Eco del rango que el backend aplicó a los KPIs. Si no viene, no lo aplicó. */
  period?: DashboardPeriod
  actionCenter?: ActionCenterSummary
  kpis?: DashboardKpis
  expiring?: { items: ExpiringItem[]; total: number }
  authorizationUtilization?: { items: AuthorizationUtilizationItem[] }
  trend?: { points: TrendPoint[] }
  documentCompliance?: DocumentComplianceBreakdown
  monthlySupervisionsPendingSignature?: MonthlySupervisionPendingSignature[]
  clinicalMonthliesPendingSignature?: ClinicalMonthlyPendingSignature[]
  /** Detalle de `actionCenter.clientDocumentsPending`, por cliente */
  clientDocumentsPendingItems?: PendingDocumentsGroup[]
  /** Detalle de `actionCenter.hrDocumentsPending`, por miembro del staff */
  hrDocumentsPendingItems?: PendingDocumentsGroup[]
}

/** Alcance del resumen: lo del usuario o lo de toda la compañía */
export type DashboardScope = "me" | "company"
