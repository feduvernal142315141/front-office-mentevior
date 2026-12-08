import {
  ServicePlanUnitOfTime,
  ServicePlanValueType,
} from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
import type { ChartConfig } from "@/lib/modules/service-plans/constants/chart.constants"
import type { RecommendationsConfig } from "@/lib/types/client-service-plan.types"

export { ServicePlanUnitOfTime, ServicePlanValueType }

export type DataCollectionType = string

/**
 * Función hipotetizada de la conducta. Vive en el item del Client Service Plan
 * (`PUT /client-service-plan-category-item/level`, contrato 2026-09-03); el
 * Assessment sólo la lee del snapshot que copia el backend.
 */
export type HypothesizedFunction = "ESCAPE" | "ATTENTION" | "SENSORY" | "TANGIBLE"

export interface DataCollectionLevel {
  /** Client-only row key (React / form). Never sent to the API. */
  id: string
  /** Persisted level record id from GET. Omit on PUT for new / catalog rows. */
  recordId?: string
  label: string
  description: string
  value?: boolean
}

export enum OperatorSmartCriteria {
  GT = "GT",
  GTE = "GTE",
  EQ = "EQ",
  LT = "LT",
  LTE = "LTE",
}

/** Read as words in the selects ("At or below (≤)"), not as bare symbols */
export const OPERATOR_SMART_CRITERIA_OPTIONS: { value: string; label: string }[] = [
  { value: OperatorSmartCriteria.GTE, label: "At or above (≥)" },
  { value: OperatorSmartCriteria.GT, label: "Above (>)" },
  { value: OperatorSmartCriteria.EQ, label: "Equal to (=)" },
  { value: OperatorSmartCriteria.LT, label: "Below (<)" },
  { value: OperatorSmartCriteria.LTE, label: "At or below (≤)" },
]

/** Operator in a sentence: "at or below 20" */
export const OPERATOR_SMART_CRITERIA_PHRASE: Record<string, string> = {
  [OperatorSmartCriteria.GTE]: "at or above",
  [OperatorSmartCriteria.GT]: "above",
  [OperatorSmartCriteria.EQ]: "equal to",
  [OperatorSmartCriteria.LT]: "below",
  [OperatorSmartCriteria.LTE]: "at or below",
}

export type ObjectiveStatus = "not_started" | "in_progress" | "mastered"

export interface DataCollectionObjectiveData {
  recordId?: string
  name: string
  statusId?: string
  status?: string
  startDate: string
  estimatedEndDate: string
  endDate: string
  operatorSmartCriteria: string
  valueSmartCriteria: number
  periodSmartCriteriaCatalogId: string
  valueDuration: number
  periodDurationCatalogId: string
  /** Output only, never sent back: who closed it. null = unknown (not "manual") */
  closedBy?: "AUTO" | "MANUAL" | null
  /** Output only, never sent back: closed objective whose data changed afterwards */
  needsReview?: boolean
}

export interface DataCollectionBaselineData {
  recordId?: string
  date: string
  /** null = día de Time-sampling sin registrar. undefined = no enviar (conserva el valor guardado) */
  value?: number | null
  /** Valor en la unidad actual del ítem (contrato 2026-11-23). Ausente = backend sin el contrato */
  normalizedValue?: number | null
  periodCatalogId: string
  /** Duración de la sesión del baseline, en la unidad del Period (solo Rate/Duration) */
  sessionDuration?: number
  /** Time-sampling (PIR/WIR/MTS): configuración propia de ese día de baseline */
  intervalLength?: number
  unitOfTime?: string
  suggestedNumberOfRecordings?: number
  /** Time-sampling: Daily Average % (string con coma o punto); es el valor que se grafica */
  dailyAveragePercent?: string
  comments?: string
  environmentalChanges?: string
  show: boolean
}

export interface DataCollectionConfig {
  id?: string
  type: DataCollectionType | ""
  weeklyDailyValue?: ServicePlanValueType
  dailyValue?: ServicePlanValueType
  unitMeasurementCatalogId?: string
  levels: DataCollectionLevel[]
  intervalLength?: number
  unitOfTime?: ServicePlanUnitOfTime
  suggestedNumberOfRecordings?: number
  cumulative?: boolean
  chart?: ChartConfig
  baselines?: DataCollectionBaselineData[]
  objectives?: DataCollectionObjectiveData[]
  recommendations?: RecommendationsConfig
}

export interface CategoryDataCollectionConfig extends DataCollectionConfig {
  categoryId: string
  categoryName: string
}

/** How the item's objectives were authored (backend field name, sic) */
export type ObjetiveType = "Mastery" | "STO"

/**
 * Cómo se muestran los environmental changes en la gráfica del item
 * (contrato 2026-09-07). Se configura por item y lo elige el proveedor.
 *
 * - `LINE`: línea de fase punteada en la fecha — el comportamiento histórico.
 * - `LIST_ONLY`: no se dibuja nada en la gráfica; sólo el listado de abajo.
 * - `LABEL`: una etiqueta corta sobre la gráfica, explicada en el listado.
 */
export type EnvironmentalChangesDisplayMode = "LINE" | "LIST_ONLY" | "LABEL"

export interface EnvironmentalChangesDisplay {
  displayMode: EnvironmentalChangesDisplayMode
  /** El listado con fecha y nota debajo de la gráfica. */
  showLegendBelow: boolean
}

/** Teaching procedure ya resuelto por el backend (contrato 2026-09-07). */
export interface TeachingProcedureRef {
  id: string
  name: string
}

export interface ItemDataCollectionConfig extends DataCollectionConfig {
  itemId: string
  itemName: string
  categoryId: string
  categoryName: string
  topography: string
  procedures: string
  active: boolean
  /**
   * Contrato 2026-09-07: el item pasó a tener varios teaching procedures y el GET
   * los devuelve **sólo** resueltos. Los ids salen de ahí; el singular viejo
   * (`teachingProcedureId`) ya no viaja y sólo se lee como fallback en el mapper.
   */
  teachingProcedureIds: string[]
  teachingProcedures: TeachingProcedureRef[]
  objetiveType?: ObjetiveType | null
  /**
   * Contrato 2026-09-07: también pasó a ser lista. En la API la clave sigue
   * llamándose `hypothesizedFunction` (singular) aunque lleve un array; acá va en
   * plural para que el tipo no mienta. La traducción vive en el service.
   */
  hypothesizedFunctions: HypothesizedFunction[]
  /** Contrato 2026-09-07; los registros sin configurar se leen como el default. */
  environmentalChanges: EnvironmentalChangesDisplay
  isCustomOverride?: boolean
}

export interface UpsertCategoryDataCollectionDto {
  servicePlanCategoryId: string
  type: DataCollectionType
  weeklyDailyValue?: ServicePlanValueType
  dailyValue?: ServicePlanValueType
  unitMeasurementCatalogId?: string
  levels: Array<{
    id?: string
    label: string
    description: string
    value?: boolean
  }>
  intervalLength?: number
  unitOfTime?: ServicePlanUnitOfTime
  suggestedNumberOfRecordings?: number
  cumulative?: boolean
  chart?: ChartConfig
}

export interface UpsertItemDataCollectionDto {
  servicePlanCategoryItemId: string
  name?: string
  topography: string
  procedures?: string
  active: boolean
  type: DataCollectionType
  weeklyDailyValue?: ServicePlanValueType
  dailyValue?: ServicePlanValueType
  unitMeasurementCatalogId?: string
  levels: Array<{
    id?: string
    label: string
    description: string
    value?: boolean
  }>
  intervalLength?: number
  unitOfTime?: ServicePlanUnitOfTime
  suggestedNumberOfRecordings?: number
  cumulative?: boolean
  chart?: ChartConfig
}

export interface LevelsLibraryGroup {
  id: string
  name: string
  items: LevelsLibraryItem[]
}

export interface LevelsLibraryItem {
  id: string
  name: string
  abbreviation: string
}
