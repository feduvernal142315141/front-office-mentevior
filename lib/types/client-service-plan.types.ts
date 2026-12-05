import type {
  EnvironmentalChangesDisplay,
  TeachingProcedureRef,
} from "@/lib/types/data-collection.types"

export interface ClientServicePlan {
  id: string
  clientId: string
  servicePlanId: string
  name: string
  description: string
  startDate?: string
  endDate?: string
  active: boolean
  categories: string[]
}

export interface CategoryBillingCode {
  id: string
  type: string
  code: string
  modifier: string | null
}

export interface ClientServicePlanCategorySummary {
  id: string
  categoryId: string
  categoryName: string
  typeEventCatalogId?: string
  typeEventCatalogName?: string
  unitMeasurementCatalogId?: string
  unitMeasurementCatalogName?: string
  canEdit?: boolean
  totalItems: number
  hasDataCollection?: boolean
  billingCodes?: CategoryBillingCode[]
  levels?: Array<{ id: string; level: string; description: string }>
}

export interface ClientServicePlanItemBaseline {
  id: string
  date: string
  /** null = día de Time-sampling sin registrar (no equivale a cero) */
  value: number | null
  /** Valor en la unidad actual del ítem (contrato 2026-11-23). Ausente = backend sin el contrato */
  normalizedValue?: number | null
  periodCatalogId: string
  /** Duración de la sesión del baseline, en la unidad del Period (solo Rate/Duration) */
  sessionDuration?: number | null
  /** Time-sampling (PIR/WIR/MTS): configuración propia de ese día de baseline */
  intervalLength?: number | null
  unitOfTime?: string | null
  suggestedNumberOfRecordings?: number | null
  /** Time-sampling: Daily Average % (string con coma o punto); es lo que se grafica */
  dailyAveragePercent?: string | null
  /** Origen del porcentaje: MANUAL (escrito por el analista) o INTERVALS (calculado con los intervalos) */
  dailyAveragePercentSource?: "MANUAL" | "INTERVALS" | null
  environmentalChanges?: string
  /** Provider who recorded the baseline (requested to backend; absent until it ships) */
  providerName?: string | null
  show: boolean
}

export interface ClientServicePlanItemObjective {
  id: string
  name: string
  statusId?: string
  status?: string
  startDate: string
  estimatedEndDate: string | null
  endDate: string
  operatorSmartCriteria: string
  valueSmartCriteria: number
  periodSmartCriteriaCatalogId: string
  valueDuration: number
  periodDurationCatalogId: string
  /** Output only, owned by backend: who closed it. null = unknown (not "manual") */
  closedBy?: "AUTO" | "MANUAL" | null
  /** Output only: closed objective whose data changed afterwards; it stays closed */
  needsReview?: boolean
}

export interface ClientServicePlanItemDataCollection {
  typeEventCatalogId: string
  unitMeasurementCatalogId: string | null
  dailyValue: string
  weeklyValue: string
  unitOfTime: string
  recordingsNumber: number
  intervalLength: number
  levels: unknown[]
}

export interface ClientServicePlanItemChart {
  id: string
  interval: string
  titleXAxes: string
  positionXAxes: string
  hideGridXAxes: boolean
  titleYAxes: string
  positionYAxes: string
  hideGridYAxes: boolean
  suggestedMinYAxes: number
  suggestedMaxYAxes: number
  showLabelObjectives: boolean
  showLineObjectives: boolean
  showBackgroundObjectives: boolean
  fontColorObjectives: string
  borderColorObjectives: string
  backgroundColorObjectives: string
  lineTypeObjectives: string
  datasetCatalogIds: string[]
  datasets: unknown[]
}

export interface ClientServicePlanCategoryMappedItem {
  id: string
  itemId: string
  itemName: string
  canEdit?: boolean
  description?: string
  active?: boolean
  order?: number
  hasDataCollection?: boolean
  hasCustomDataCollection?: boolean
  /** Contrato 2026-09-07: llegan resueltos y pueden ser varios. */
  teachingProcedures?: TeachingProcedureRef[]
  /** Cómo pinta este item sus environmental changes (contrato 2026-09-07). */
  environmentalChanges?: EnvironmentalChangesDisplay
  baseline?: ClientServicePlanItemBaseline[]
  objetive?: ClientServicePlanItemObjective[]
  dataCollection?: ClientServicePlanItemDataCollection | null
  chart?: ClientServicePlanItemChart | null
}

export interface ClientItemCatalogItem {
  id: string
  categoryId: string
  name: string
  canEdit?: boolean
}

export interface AssignItemsToClientServicePlanCategoryDto {
  clientServicePlanCategoryId: string
  itemIds: string[]
}

export interface UpdateClientServicePlanDto {
  id: string
  clientId: string
  name: string
  startDate?: string
  endDate?: string
  description?: string
  active: boolean
  categories: string[]
}

// --- Recommendations Types ---

export interface RecommendationCatalogItem {
  id: string
  name: string
  group?: string
}

/** Shape returned by the GET /client-service-plan-category-item/{id}/level → recommendation */
export interface ApiRecommendationItem {
  id: string
  name: string
}

/** Parsed recommendations stored in DataCollectionConfig (form-ready: just IDs). */
export interface RecommendationsConfig {
  strategyId: string
  activitiesToOccurrence: string[]
  preventiveStrategies: string[]
  replacements: string[]
  interventions: string[]
  reinforcers: string[]
}

/** PUT payload shape nested under "recommendation" key. null = empty. */
export interface ApiRecommendationsPayload {
  strategyId: string | null
  activitiesToOccurrence: string[] | null
  preventiveStrategies: string[] | null
  replacements: string[] | null
  interventions: string[] | null
  reinforcers: string[] | null
}
