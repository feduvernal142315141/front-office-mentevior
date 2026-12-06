import {
  parseServicePlanUnitOfTime,
  parseServicePlanValueType,
  ServicePlanUnitOfTime,
  ServicePlanValueType,
} from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
import { serviceDelete, serviceGet, servicePatch, servicePostSilent, servicePut } from "@/lib/services/baseService"
import { getApiErrorMessage } from "@/lib/utils/api-error-message"
import { parseObjectiveClosedBy } from "@/lib/modules/data-collection-chart/objectives"
import { parseHypothesizedFunctions } from "@/lib/constants/hypothesized-function"
import { parseEnvironmentalChanges } from "@/lib/constants/environmental-changes"
import {
  AxisPositionX,
  AxisPositionY,
  ChartInterval,
  ChartLineType,
  DEFAULT_CHART_CONFIG,
  ObjectivesLineType,
  PointStyle,
  normalizeAxisTitle,
  type ChartConfig,
  type ChartDatasetVisualConfig,
  type ChartObjectivesVisualConfig,
} from "@/lib/modules/service-plans/constants/chart.constants"
import type {
  DataCollectionBaselineData,
  DataCollectionConfig,
  DataCollectionLevel,
  DataCollectionObjectiveData,
  DataCollectionType,
  HypothesizedFunction,
  TeachingProcedureRef,
  EnvironmentalChangesDisplay,
  ItemDataCollectionConfig,
  ObjetiveType,
} from "@/lib/types/data-collection.types"
import type {
  ApiRecommendationsPayload,
  RecommendationsConfig,
} from "@/lib/types/client-service-plan.types"

// --- Internal API shapes (mirror of data-collection.service.ts) ---

interface ApiLevel {
  id?: string
  level?: string
  description?: string
}

interface ApiDataCollection {
  typeEventCatalogId?: string
  dailyValue?: ServicePlanValueType
  weeklyValue?: ServicePlanValueType
  unitOfTime?: ServicePlanUnitOfTime
  unitMeasurementCatalogId?: string
  recordingsNumber?: number
  intervalLength?: number
  levels?: ApiLevel[]
}

interface ApiChartDataset {
  datasetCatalogId?: string
  title?: string
  axis?: string
  type?: ChartLineType | string
  pointStyle?: PointStyle | string
  spanGaps?: boolean
  showValues?: boolean
  unpin?: boolean
  stacked?: boolean
  borderColor?: string
  backgroundColor?: string
  trendlineColor?: string
}

interface ApiChart {
  interval?: ChartInterval | string
  titleXAxes?: string
  positionXAxes?: AxisPositionX | string
  hideGridXAxes?: boolean
  titleYAxes?: string
  positionYAxes?: AxisPositionY | string
  hideGridYAxes?: boolean
  suggestedMinYAxes?: number
  suggestedMaxYAxes?: number
  showLabelObjectives?: boolean
  showLineObjectives?: boolean
  showBackgroundObjectives?: boolean
  fontColorObjectives?: string
  borderColorObjectives?: string
  backgroundColorObjectives?: string
  lineTypeObjectives?: ObjectivesLineType | string
  datasets?: ApiChartDataset[]
}

// --- Baselines ---

interface ApiBaseline {
  id?: string
  date?: string
  value?: number | string | null
  normalizedValue?: number | null
  periodCatalogId?: string
  sessionDuration?: number | string | null
  intervalLength?: number | string | null
  unitOfTime?: string | null
  suggestedNumberOfRecordings?: number | string | null
  dailyAveragePercent?: number | string | null
  comments?: string
  environmentalChanges?: string
  show?: boolean | number | string
}

function normalizeBaselines(raw: unknown): DataCollectionBaselineData[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((entry): DataCollectionBaselineData | null => {
      if (!entry || typeof entry !== "object") return null
      const b = entry as ApiBaseline
      const date = asString(b.date)
      if (!date) return null
      return {
        recordId: asOptionalString(b.id),
        date,
        // null = Time-sampling sin registrar; no se convierte en 0
        value: b.value === null ? null : (asOptionalNumber(b.value) ?? 0),
        ...(b.normalizedValue !== undefined ? { normalizedValue: b.normalizedValue } : {}),
        periodCatalogId: asString(b.periodCatalogId),
        sessionDuration: asOptionalNumber(b.sessionDuration),
        intervalLength: asOptionalNumber(b.intervalLength),
        unitOfTime: asOptionalString(b.unitOfTime),
        suggestedNumberOfRecordings: asOptionalNumber(b.suggestedNumberOfRecordings),
        dailyAveragePercent: b.dailyAveragePercent != null && String(b.dailyAveragePercent).trim() !== "" ? String(b.dailyAveragePercent) : undefined,
        comments: asString(b.comments),
        environmentalChanges: asString(b.environmentalChanges),
        show: asBoolean(b.show, true),
      }
    })
    .filter((b): b is DataCollectionBaselineData => b !== null)
}

interface ApiObjective {
  id?: string
  name?: string
  statusId?: string
  status?: string
  startDate?: string
  estimatedEndDate?: string
  endDate?: string
  operatorSmartCriteria?: string
  valueSmartCriteria?: number | string
  periodSmartCriteriaCatalogId?: string
  valueDuration?: number | string
  periodDurationCatalogId?: string
  closedBy?: string | null
  needsReview?: boolean
}

export function normalizeObjectives(raw: unknown): DataCollectionObjectiveData[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((entry): DataCollectionObjectiveData | null => {
      if (!entry || typeof entry !== "object") return null
      const o = entry as ApiObjective
      return {
        recordId: asOptionalString(o.id),
        name: asString(o.name),
        statusId: asOptionalString(o.statusId),
        status: asOptionalString(o.status),
        startDate: asString(o.startDate),
        estimatedEndDate: asString(o.estimatedEndDate),
        endDate: asString(o.endDate),
        operatorSmartCriteria: asString(o.operatorSmartCriteria),
        valueSmartCriteria: asOptionalNumber(o.valueSmartCriteria) ?? 0,
        periodSmartCriteriaCatalogId: asString(o.periodSmartCriteriaCatalogId),
        valueDuration: asOptionalNumber(o.valueDuration) ?? 0,
        periodDurationCatalogId: asString(o.periodDurationCatalogId),
        closedBy: parseObjectiveClosedBy(o.closedBy),
        needsReview: o.needsReview === true,
      }
    })
    .filter((o): o is DataCollectionObjectiveData => o !== null)
}

// closedBy and needsReview are owned by backend: they are read, never sent back
export function toApiObjectives(objectives: DataCollectionObjectiveData[]): ApiObjective[] {
  return objectives.map((o) => ({
    ...(o.recordId ? { id: o.recordId } : {}),
    name: o.name,
    startDate: o.startDate,
    estimatedEndDate: o.estimatedEndDate,
    // endDate is read-only — owned by backend, set only on mastery evaluation
    operatorSmartCriteria: o.operatorSmartCriteria,
    valueSmartCriteria: o.valueSmartCriteria,
    periodSmartCriteriaCatalogId: o.periodSmartCriteriaCatalogId,
    valueDuration: o.valueDuration,
    periodDurationCatalogId: o.periodDurationCatalogId,
  }))
}

// --- Recommendations ---

interface ApiRecommendationItem {
  id?: string
  name?: string
}

interface ApiRecommendation {
  strategyId?: string
  activitiesToOccurrence?: ApiRecommendationItem[]
  preventiveStrategies?: ApiRecommendationItem[]
  replacements?: ApiRecommendationItem[]
  interventions?: ApiRecommendationItem[]
  reinforcers?: ApiRecommendationItem[]
}

function fromApiRecommendations(raw: unknown): RecommendationsConfig | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const rec = raw as ApiRecommendation
  const strategyId = asString(rec.strategyId)
  const extractIds = (arr: unknown): string[] => {
    if (!Array.isArray(arr)) return []
    return arr
      .map((item) => {
        if (typeof item === "string") return item
        if (item && typeof item === "object" && "id" in item) return asString((item as ApiRecommendationItem).id)
        return ""
      })
      .filter((id) => id.length > 0)
  }
  const activitiesToOccurrence = extractIds(rec.activitiesToOccurrence)
  const preventiveStrategies = extractIds(rec.preventiveStrategies)
  const replacements = extractIds(rec.replacements)
  const interventions = extractIds(rec.interventions)
  const reinforcers = extractIds(rec.reinforcers)
  const hasContent =
    strategyId.length > 0 ||
    activitiesToOccurrence.length > 0 ||
    preventiveStrategies.length > 0 ||
    replacements.length > 0 ||
    interventions.length > 0 ||
    reinforcers.length > 0
  if (!hasContent) return undefined
  return { strategyId, activitiesToOccurrence, preventiveStrategies, replacements, interventions, reinforcers }
}

function toApiRecommendations(rec: RecommendationsConfig | undefined): ApiRecommendationsPayload {
  if (!rec) {
    return {
      strategyId: null,
      activitiesToOccurrence: null,
      preventiveStrategies: null,
      replacements: null,
      interventions: null,
      reinforcers: null,
    }
  }
  return {
    strategyId: rec.strategyId || null,
    activitiesToOccurrence: rec.activitiesToOccurrence.length > 0 ? rec.activitiesToOccurrence : null,
    preventiveStrategies: rec.preventiveStrategies.length > 0 ? rec.preventiveStrategies : null,
    replacements: rec.replacements.length > 0 ? rec.replacements : null,
    interventions: rec.interventions.length > 0 ? rec.interventions : null,
    reinforcers: rec.reinforcers.length > 0 ? rec.reinforcers : null,
  }
}

// Client-specific payload shapes
interface ClientCategoryPayload {
  clientServicePlanCategoryId: string
  dataCollection: ApiDataCollection
  chart?: ApiChart
  baseline?: ApiBaseline[]
  objetive?: ApiObjective[]
  recommendation?: ApiRecommendationsPayload
}

interface ClientItemPayload {
  clientServicePlanCategoryItemId: string
  name?: string
  description: string
  procedures?: string | null
  status: boolean
  /** Reemplaza la colección completa; `[]` la limpia (contrato 2026-09-07). */
  teachingProcedureIds?: string[]
  objetiveType?: ObjetiveType
  /** En la API la clave es singular aunque lleve la lista. */
  hypothesizedFunction?: HypothesizedFunction[]
  dataCollection: ApiDataCollection
  chart?: ApiChart
  baseline?: ApiBaseline[]
  objetive?: ApiObjective[]
}

interface ApiResponse {
  dataCollection?: ApiDataCollection
  chart?: ApiChart
  baseline?: ApiBaseline[]
  objetive?: ApiObjective[]
  recommendation?: ApiRecommendation
  typeEventCatalogId?: string
  dailyValue?: ServicePlanValueType
  weeklyValue?: ServicePlanValueType
  unitOfTime?: ServicePlanUnitOfTime
  unitMeasurementCatalogId?: string
  recordingsNumber?: number
  intervalLength?: number
  levels?: ApiLevel[]
  description?: string
  topography?: string
  procedures?: string
  status?: boolean
  name?: string
  /** Contrato 2026-09-07: el GET los devuelve resueltos y sin los ids sueltos. */
  teachingProcedures?: Array<{ id?: unknown; name?: unknown }>
  /** @deprecated Anterior al 2026-09-07; se sigue leyendo por si queda un entorno viejo */
  teachingProcedureId?: string
  /** @deprecated Anterior a `teachingProcedureId` */
  teachingMethodId?: string
  objetiveType?: string
  /** Lista desde el 2026-09-07; los registros viejos llegan como string suelto. */
  hypothesizedFunction?: string | string[]
  /** Cómo pinta el item sus environmental changes (contrato 2026-09-07). */
  environmentalChanges?: unknown
  clientServicePlanCategoryItemId?: string
}

/**
 * El GET devuelve los teaching procedures resueltos. Si un entorno todavía manda
 * el id suelto lo aceptamos, pero sin nombre: la pantalla lo resuelve contra el
 * catálogo, igual que hacía antes.
 */
function normalizeTeachingProcedures(entity: ApiResponse): TeachingProcedureRef[] {
  if (Array.isArray(entity.teachingProcedures)) {
    return entity.teachingProcedures
      .map((entry) => ({ id: asString(entry?.id), name: asString(entry?.name) }))
      .filter((entry) => entry.id.length > 0)
  }
  const legacyId = asOptionalString(entity.teachingProcedureId ?? entity.teachingMethodId)
  return legacyId ? [{ id: legacyId, name: "" }] : []
}

export interface UpsertClientCategoryDataCollectionDto {
  clientServicePlanCategoryId: string
  type: DataCollectionType
  weeklyDailyValue?: ServicePlanValueType
  dailyValue?: ServicePlanValueType
  unitMeasurementCatalogId?: string
  levels: Array<{ id?: string; label: string; description: string; value?: boolean }>
  intervalLength?: number
  unitOfTime?: ServicePlanUnitOfTime
  suggestedNumberOfRecordings?: number
  cumulative?: boolean
  chart?: ChartConfig
  baselines?: DataCollectionBaselineData[]
  objectives?: DataCollectionObjectiveData[]
  recommendations?: RecommendationsConfig
}

export interface UpsertClientItemDataCollectionDto {
  clientServicePlanCategoryItemId: string
  name?: string
  topography: string
  procedures?: string
  active: boolean
  /**
   * Omitir la clave deja intacto lo persistido; `[]` limpia la colección.
   * Sólo la manda la pantalla que expone el selector (ItemDetailPanel).
   */
  teachingProcedureIds?: string[]
  /** Omitted (or null) leaves the persisted value untouched on the backend */
  objetiveType?: ObjetiveType | null
  /** Mismo criterio que `teachingProcedureIds`: omitir preserva, `[]` limpia. */
  hypothesizedFunctions?: HypothesizedFunction[]
  type: DataCollectionType
  weeklyDailyValue?: ServicePlanValueType
  dailyValue?: ServicePlanValueType
  unitMeasurementCatalogId?: string
  levels: Array<{ id?: string; label: string; description: string; value?: boolean }>
  intervalLength?: number
  unitOfTime?: ServicePlanUnitOfTime
  suggestedNumberOfRecordings?: number
  cumulative?: boolean
  chart?: ChartConfig
  baselines?: DataCollectionBaselineData[]
  objectives?: DataCollectionObjectiveData[]
  recommendations?: RecommendationsConfig
}

// --- Normalization helpers ---

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&#34;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
}

function asString(value: unknown): string {
  if (typeof value === "string") return decodeHtmlEntities(value)
  if (typeof value === "number") return String(value)
  return ""
}

function asOptionalString(value: unknown): string | undefined {
  const parsed = asString(value).trim()
  return parsed.length > 0 ? parsed : undefined
}

function asOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Number(value.trim())
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value
  return fallback
}

function asEnum<T extends string>(value: unknown, enumObject: Record<string, T>, fallback: T): T {
  if (typeof value !== "string") return fallback
  const upper = value.toUpperCase()
  const values = Object.values(enumObject) as string[]
  return values.includes(upper) ? (upper as T) : fallback
}

function extractEntity(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw
  const wrapped = raw as { entity?: unknown; data?: unknown }
  if (wrapped.entity && typeof wrapped.entity === "object") return wrapped.entity
  if (wrapped.data && typeof wrapped.data === "object") {
    const dataEntity = (wrapped.data as { entity?: unknown }).entity
    if (dataEntity && typeof dataEntity === "object") return dataEntity
    return wrapped.data
  }
  return raw
}

function normalizeLevels(rawLevels: unknown): DataCollectionLevel[] {
  if (!Array.isArray(rawLevels)) return []
  return rawLevels
    .map((entry): DataCollectionLevel | null => {
      if (!entry || typeof entry !== "object") return null
      const level = entry as ApiLevel
      const label = asString(level.level)
      const description = asString(level.description)
      const id = asOptionalString(level.id)
      if (!label && !description) return null
      return {
        id: crypto.randomUUID(),
        ...(id ? { recordId: id } : {}),
        label,
        description,
      }
    })
    .filter((entry): entry is DataCollectionLevel => entry !== null)
}

function extractApiDataCollection(response: ApiResponse): ApiDataCollection | null {
  if (response.dataCollection && typeof response.dataCollection === "object") {
    return response.dataCollection
  }
  const typeEventCatalogId = asOptionalString(response.typeEventCatalogId)
  const hasLegacyFields =
    typeEventCatalogId ||
    response.dailyValue ||
    response.weeklyValue ||
    response.unitOfTime ||
    asOptionalString(response.unitMeasurementCatalogId) ||
    response.recordingsNumber !== undefined ||
    response.intervalLength !== undefined ||
    (Array.isArray(response.levels) && response.levels.length > 0)
  if (!hasLegacyFields) return null
  return {
    typeEventCatalogId,
    dailyValue: response.dailyValue,
    weeklyValue: response.weeklyValue,
    unitOfTime: response.unitOfTime,
    unitMeasurementCatalogId: asOptionalString(response.unitMeasurementCatalogId),
    recordingsNumber: response.recordingsNumber,
    intervalLength: response.intervalLength,
    levels: response.levels,
  }
}

function fromApiDataCollection(dc: ApiDataCollection): DataCollectionConfig {
  return {
    type: asString(dc.typeEventCatalogId),
    dailyValue: parseServicePlanValueType(dc.dailyValue),
    weeklyDailyValue: parseServicePlanValueType(dc.weeklyValue),
    unitOfTime: parseServicePlanUnitOfTime(dc.unitOfTime),
    unitMeasurementCatalogId: asOptionalString(dc.unitMeasurementCatalogId),
    suggestedNumberOfRecordings: asOptionalNumber(dc.recordingsNumber),
    intervalLength: asOptionalNumber(dc.intervalLength),
    levels: normalizeLevels(dc.levels),
  }
}

function fromApiDataset(dataset: ApiChartDataset): ChartDatasetVisualConfig {
  const config: ChartDatasetVisualConfig = {
    title: asString(dataset.title),
    axis: normalizeAxisTitle(asString(dataset.axis)),
    type: asEnum(dataset.type, ChartLineType, ChartLineType.LINE),
    pointStyle: asEnum(dataset.pointStyle, PointStyle, PointStyle.CIRCLE),
    borderColor: asString(dataset.borderColor),
    backgroundColor: asString(dataset.backgroundColor),
    trendlineColor: asString(dataset.trendlineColor),
    spanGaps: asBoolean(dataset.spanGaps),
    showValues: asBoolean(dataset.showValues),
  }
  if (typeof dataset.unpin === "boolean") config.unpin = dataset.unpin
  if (typeof dataset.stacked === "boolean") config.stacked = dataset.stacked
  return config
}

function fromApiChart(chart: ApiChart): ChartConfig {
  const datasets = Array.isArray(chart.datasets) ? chart.datasets : []
  const datasetIds: string[] = []
  const datasetConfigs: Record<string, ChartDatasetVisualConfig> = {}
  for (const dataset of datasets) {
    const id = asOptionalString(dataset.datasetCatalogId)
    if (!id) continue
    datasetIds.push(id)
    datasetConfigs[id] = fromApiDataset(dataset)
  }
  const objectives: ChartObjectivesVisualConfig = {
    showLabel: asBoolean(chart.showLabelObjectives, true),
    fontColor: asString(chart.fontColorObjectives) || DEFAULT_CHART_CONFIG.objectives!.fontColor,
    showLine: asBoolean(chart.showLineObjectives, true),
    borderColor: asString(chart.borderColorObjectives) || DEFAULT_CHART_CONFIG.objectives!.borderColor,
    lineType: asEnum(chart.lineTypeObjectives, ObjectivesLineType, ObjectivesLineType.DASHED),
    showBackground: asBoolean(chart.showBackgroundObjectives),
    backgroundColor:
      asString(chart.backgroundColorObjectives) || DEFAULT_CHART_CONFIG.objectives!.backgroundColor,
  }
  return {
    datasets: datasetIds,
    interval: asEnum(chart.interval, ChartInterval, DEFAULT_CHART_CONFIG.interval),
    xAxis: {
      title: asString(chart.titleXAxes),
      position: asEnum(chart.positionXAxes, AxisPositionX, AxisPositionX.BOTTOM),
      hideGrid: asBoolean(chart.hideGridXAxes),
    },
    yAxis: {
      title: normalizeAxisTitle(asString(chart.titleYAxes)) || DEFAULT_CHART_CONFIG.yAxis.title,
      position: asEnum(chart.positionYAxes, AxisPositionY, AxisPositionY.LEFT),
      hideGrid: asBoolean(chart.hideGridYAxes),
      suggestedMin: asOptionalNumber(chart.suggestedMinYAxes),
      suggestedMax: asOptionalNumber(chart.suggestedMaxYAxes),
    },
    datasetConfigs,
    objectives,
  }
}

/** Chart settings from the raw `chart` block of an item payload; undefined when it has none */
export function parseClientChartConfig(raw: unknown): ChartConfig | undefined {
  const chart = raw as ApiChart | null | undefined
  return chart && hasChartContent(chart) ? fromApiChart(chart) : undefined
}

function hasChartContent(chart?: ApiChart): boolean {
  if (!chart || typeof chart !== "object") return false
  return (
    !!chart.interval ||
    !!chart.titleXAxes ||
    !!chart.titleYAxes ||
    (Array.isArray(chart.datasets) && chart.datasets.length > 0)
  )
}

function hasDataCollectionContent(config: DataCollectionConfig): boolean {
  return (
    config.type.length > 0 ||
    config.levels.length > 0 ||
    config.dailyValue !== undefined ||
    config.weeklyDailyValue !== undefined
  )
}

function fromApiResponse(raw: unknown): DataCollectionConfig | null {
  const entity = extractEntity(raw)
  if (!entity || typeof entity !== "object") return null
  const response = entity as ApiResponse
  const dataCollection = extractApiDataCollection(response)
  const chartRaw = response.chart
  const hasChart = hasChartContent(chartRaw)
  if (!dataCollection && !hasChart) return null
  const config = dataCollection
    ? fromApiDataCollection(dataCollection)
    : ({ type: "", levels: [] as DataCollectionLevel[] } satisfies DataCollectionConfig)
  if (hasChart && chartRaw) config.chart = fromApiChart(chartRaw)
  config.baselines = normalizeBaselines(response.baseline)
  config.objectives = normalizeObjectives(response.objetive)
  config.recommendations = fromApiRecommendations(response.recommendation)
  if (!hasDataCollectionContent(config) && !config.chart && !config.baselines.length && !config.objectives.length && !config.recommendations) return null
  return config
}

function fromApiItemResponse(raw: unknown, fallbackItemId: string): ItemDataCollectionConfig | null {
  const entity = extractEntity(raw)
  if (!entity || typeof entity !== "object") return null
  const itemEntity = entity as ApiResponse
  const dataCollection = extractApiDataCollection(itemEntity)
  const chartRaw = itemEntity.chart
  const hasChart = hasChartContent(chartRaw)
  const topography = asString(itemEntity.description) || asString(itemEntity.topography)
  const procedures = asString(itemEntity.procedures)
  const active = typeof itemEntity.status === "boolean" ? itemEntity.status : true
  const name = asString(itemEntity.name)
  const itemId = asOptionalString(itemEntity.clientServicePlanCategoryItemId) ?? fallbackItemId
  const hypothesizedFunctions = parseHypothesizedFunctions(itemEntity.hypothesizedFunction)
  const teachingProcedures = normalizeTeachingProcedures(itemEntity)
  const environmentalChanges = parseEnvironmentalChanges(itemEntity.environmentalChanges)
  const base = dataCollection
    ? fromApiDataCollection(dataCollection)
    : { type: "", levels: [] as DataCollectionLevel[] }
  if (hasChart && chartRaw) base.chart = fromApiChart(chartRaw)
  base.baselines = normalizeBaselines(itemEntity.baseline)
  base.objectives = normalizeObjectives(itemEntity.objetive)
  base.recommendations = fromApiRecommendations(itemEntity.recommendation)
  const hasContent =
    hasDataCollectionContent(base) ||
    !!base.chart ||
    topography.length > 0 ||
    typeof itemEntity.status === "boolean" ||
    hypothesizedFunctions.length > 0 ||
    teachingProcedures.length > 0 ||
    (base.baselines && base.baselines.length > 0) ||
    (base.objectives && base.objectives.length > 0) ||
    !!base.recommendations
  if (!hasContent) return null
  return {
    ...base,
    itemId,
    itemName: name,
    categoryId: "",
    categoryName: "",
    topography,
    procedures,
    active,
    teachingProcedures,
    teachingProcedureIds: teachingProcedures.map((entry) => entry.id),
    objetiveType:
      itemEntity.objetiveType === "Mastery" || itemEntity.objetiveType === "STO"
        ? itemEntity.objetiveType
        : null,
    hypothesizedFunctions,
    environmentalChanges,
    isCustomOverride: !!dataCollection && hasDataCollectionContent(base),
  }
}

// --- Serialize to API ---

function toApiDataCollection(dto: UpsertClientCategoryDataCollectionDto | UpsertClientItemDataCollectionDto): ApiDataCollection {
  const dc: ApiDataCollection = {
    typeEventCatalogId: dto.type,
    levels: dto.levels.map((level) => {
      const entry: ApiLevel = { level: level.label, description: level.description }
      if (level.id) entry.id = level.id
      return entry
    }),
  }
  if (dto.dailyValue) dc.dailyValue = dto.dailyValue
  if (dto.weeklyDailyValue) dc.weeklyValue = dto.weeklyDailyValue
  if (dto.unitOfTime) dc.unitOfTime = dto.unitOfTime
  if (dto.unitMeasurementCatalogId) dc.unitMeasurementCatalogId = dto.unitMeasurementCatalogId
  if (dto.suggestedNumberOfRecordings !== undefined) dc.recordingsNumber = dto.suggestedNumberOfRecordings
  if (dto.intervalLength !== undefined) dc.intervalLength = dto.intervalLength
  return dc
}

function toApiChart(chart: ChartConfig): ApiChart {
  const datasets: ApiChartDataset[] = chart.datasets.map((datasetId) => {
    const config = chart.datasetConfigs?.[datasetId]
    const entry: ApiChartDataset = {
      datasetCatalogId: datasetId,
      title: config?.title ?? "",
      axis: config?.axis ?? chart.yAxis.title,
      type: config?.type ?? ChartLineType.LINE,
      pointStyle: config?.pointStyle ?? PointStyle.CIRCLE,
      spanGaps: !!config?.spanGaps,
      showValues: !!config?.showValues,
      unpin: !!config?.unpin,
      borderColor: config?.borderColor ?? "",
      backgroundColor: config?.backgroundColor ?? "",
      trendlineColor: config?.trendlineColor ?? "",
    }
    if (typeof config?.stacked === "boolean") entry.stacked = config.stacked
    return entry
  })
  const apiChart: ApiChart = {
    interval: chart.interval,
    titleXAxes: chart.xAxis.title,
    positionXAxes: chart.xAxis.position,
    hideGridXAxes: chart.xAxis.hideGrid,
    titleYAxes: chart.yAxis.title,
    positionYAxes: chart.yAxis.position,
    hideGridYAxes: chart.yAxis.hideGrid,
    datasets,
  }
  if (chart.yAxis.suggestedMin !== undefined) apiChart.suggestedMinYAxes = chart.yAxis.suggestedMin
  if (chart.yAxis.suggestedMax !== undefined) apiChart.suggestedMaxYAxes = chart.yAxis.suggestedMax
  if (chart.objectives) {
    apiChart.showLabelObjectives = chart.objectives.showLabel
    apiChart.showLineObjectives = chart.objectives.showLine
    apiChart.showBackgroundObjectives = chart.objectives.showBackground
    apiChart.fontColorObjectives = chart.objectives.fontColor
    apiChart.borderColorObjectives = chart.objectives.borderColor
    apiChart.backgroundColorObjectives = chart.objectives.backgroundColor
    apiChart.lineTypeObjectives = chart.objectives.lineType
  }
  return apiChart
}

function toApiBaselines(baselines: DataCollectionBaselineData[]): ApiBaseline[] {
  return baselines.map((b) => ({
    ...(b.recordId ? { id: b.recordId } : {}),
    date: b.date,
    ...(b.value !== undefined ? { value: b.value } : {}),
    periodCatalogId: b.periodCatalogId,
    ...(b.sessionDuration != null ? { sessionDuration: b.sessionDuration } : {}),
    ...(b.intervalLength != null ? { intervalLength: b.intervalLength } : {}),
    ...(b.unitOfTime ? { unitOfTime: b.unitOfTime } : {}),
    ...(b.suggestedNumberOfRecordings != null ? { suggestedNumberOfRecordings: b.suggestedNumberOfRecordings } : {}),
    ...(b.dailyAveragePercent ? { dailyAveragePercent: b.dailyAveragePercent } : {}),
    environmentalChanges: b.environmentalChanges ?? b.comments ?? "",
    show: b.show,
  }))
}

// --- Public API ---

export async function getClientCategoryDataCollection(
  clientServicePlanCategoryId: string
): Promise<DataCollectionConfig | null> {
  const response = await serviceGet<unknown>(
    `/client-service-plan-category/${clientServicePlanCategoryId}/level`
  )
  if (response?.status === 404) return null
  if (!response || (response.status !== 200 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to load category data collection"))
  }
  if (response.status === 204 || !response.data) return null
  return fromApiResponse(response.data)
}

export async function upsertClientCategoryDataCollection(
  dto: UpsertClientCategoryDataCollectionDto
): Promise<void> {
  const payload: ClientCategoryPayload = {
    clientServicePlanCategoryId: dto.clientServicePlanCategoryId,
    dataCollection: toApiDataCollection(dto),
  }
  if (dto.chart) payload.chart = toApiChart(dto.chart)
  payload.baseline = dto.baselines ? toApiBaselines(dto.baselines) : []
  payload.objetive = dto.objectives ? toApiObjectives(dto.objectives) : []
  payload.recommendation = toApiRecommendations(dto.recommendations)
  const response = await servicePut<ClientCategoryPayload, unknown>(
    `/client-service-plan-category/level`,
    payload
  )
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to save category data collection"))
  }
}

export async function deleteClientCategoryLevel(levelId: string): Promise<void> {
  const response = await serviceDelete<unknown>(`/client-service-plan-category-level/${levelId}`)
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to delete level"))
  }
}

export async function getClientItemDataCollection(
  clientServicePlanCategoryItemId: string
): Promise<ItemDataCollectionConfig | null> {
  const response = await serviceGet<unknown>(
    `/client-service-plan-category-item/${clientServicePlanCategoryItemId}/level`
  )
  if (response?.status === 404) return null
  if (!response || (response.status !== 200 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to load item data collection"))
  }
  if (response.status === 204 || !response.data) return null
  return fromApiItemResponse(response.data, clientServicePlanCategoryItemId)
}

export async function upsertClientItemDataCollection(
  dto: UpsertClientItemDataCollectionDto
): Promise<void> {
  const payload: ClientItemPayload = {
    clientServicePlanCategoryItemId: dto.clientServicePlanCategoryItemId,
    description: dto.topography,
    procedures: dto.procedures ?? null,
    status: dto.active,
    dataCollection: toApiDataCollection(dto),
  }
  if (dto.name?.trim()) payload.name = dto.name.trim()
  // Los dos reemplazan la colección completa: `[]` limpia, omitir preserva.
  if (dto.teachingProcedureIds !== undefined) payload.teachingProcedureIds = dto.teachingProcedureIds
  if (dto.hypothesizedFunctions !== undefined) {
    payload.hypothesizedFunction = dto.hypothesizedFunctions
  }
  // Only valid enum values travel; null/undefined keep the backend's stored value
  if (dto.objetiveType) payload.objetiveType = dto.objetiveType
  if (dto.chart) payload.chart = toApiChart(dto.chart)
  payload.baseline = dto.baselines ? toApiBaselines(dto.baselines) : []
  payload.objetive = dto.objectives ? toApiObjectives(dto.objectives) : []
  const response = await servicePut<ClientItemPayload, unknown>(
    `/client-service-plan-category-item/level`,
    payload
  )
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to save item data collection"))
  }
}

export async function deleteClientItemLevel(levelId: string): Promise<void> {
  const response = await serviceDelete<unknown>(
    `/client-service-plan-category-item-level/${levelId}`
  )
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to delete level"))
  }
}

// --- Baseline deletes ---

export async function deleteClientCategoryBaseline(baselineId: string): Promise<void> {
  const response = await serviceDelete<unknown>(
    `/client-service-plan-category-baseline/${baselineId}`
  )
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to delete baseline"))
  }
}

export async function deleteClientItemBaseline(baselineId: string): Promise<void> {
  const response = await serviceDelete<unknown>(
    `/client-service-plan-category-item-baseline/${baselineId}`
  )
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to delete baseline"))
  }
}

// --- Objective deletes ---

export async function deleteClientCategoryObjective(objectiveId: string): Promise<void> {
  const response = await serviceDelete<unknown>(
    `/client-service-plan-category-objetive/${objectiveId}`
  )
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to delete objective"))
  }
}

export async function deleteClientItemObjective(objectiveId: string): Promise<void> {
  const response = await serviceDelete<unknown>(
    `/client-service-plan-category-item-objetive/${objectiveId}`
  )
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to delete objective"))
  }
}

// --- Objective review ---

/**
 * POST /client-service-plan-category-item-objetive/{id}/review
 * A clinician confirms a closed objective flagged `needsReview` stays closed.
 * Requires the `clinical_review` permission (403 otherwise).
 */
export async function reviewItemObjective(objectiveId: string, justification: string): Promise<void> {
  const response = await servicePostSilent<{ decision: "KEEP_CLOSED"; justification: string }, unknown>(
    `/client-service-plan-category-item-objetive/${encodeURIComponent(objectiveId)}/review`,
    { decision: "KEEP_CLOSED", justification },
  )
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to mark the objective as reviewed"))
  }
}

// --- Objective PATCH ---

export async function patchItemObjectiveStartDate(
  objectiveId: string,
  startDate: string
): Promise<void> {
  const response = await servicePatch<{ startDate: string }, unknown>(
    `/client-service-plan-category-item-objetive/${objectiveId}`,
    { startDate }
  )
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to update objective start date"))
  }
}

// --- Baseline values bulk update ---

export interface UpdateBaselineValueEntry {
  id: string
  /** null = reinicia el resultado de un día de Time-sampling */
  value: number | null
  /** Time-sampling: Daily Average % recalculado al editar los "+" en la datasheet */
  dailyAveragePercent?: string
  /** Nota del baseline editada desde la grilla del datasheet */
  environmentalChanges?: string | null
}

export async function updateBaselineValues(
  baselines: UpdateBaselineValueEntry[]
): Promise<void> {
  const response = await servicePut<{ baselines: UpdateBaselineValueEntry[] }, unknown>(
    `/client-service-plan-category-item-baseline/values`,
    { baselines }
  )
  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to update baseline values"))
  }
}

/**
 * Guarda cómo se muestran los environmental changes del item.
 *
 * Va por su propio endpoint (contrato 2026-09-07) y no por el `PUT …/level`:
 * toca sólo esos dos campos, así que guardarlo no puede pisar nada del resto de
 * la configuración del item.
 */
export async function patchClientItemEnvironmentalChanges(
  clientServicePlanCategoryItemId: string,
  display: EnvironmentalChangesDisplay,
): Promise<void> {
  const response = await servicePatch<EnvironmentalChangesDisplay, unknown>(
    `/client-service-plan-category-item/${clientServicePlanCategoryItemId}/environmental-changes`,
    display,
  )
  if (!response || (response.status !== 200 && response.status !== 204)) {
    throw new Error(
      getApiErrorMessage(response?.data, "Failed to save the environmental changes display"),
    )
  }
}
