"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams } from "next/navigation"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  ArrowLeft,
  Loader2,
  Plus,
  Save,
} from "lucide-react"
import { toast } from "@/lib/compat/sonner"
import { cn } from "@/lib/utils"
import { FloatingNumberStepper } from "@/components/custom/FloatingNumberStepper"
import { HYPOTHESIZED_FUNCTION_OPTIONS } from "@/lib/constants/hypothesized-function"

import { FloatingInput } from "@/components/custom/FloatingInput"
import { FloatingSelect } from "@/components/custom/FloatingSelect"
import { MultiSelect } from "@/components/custom/MultiSelect"
import {
  DEFAULT_ENVIRONMENTAL_CHANGES,
  ENVIRONMENTAL_CHANGES_DISPLAY_OPTIONS,
} from "@/lib/constants/environmental-changes"
import type { EnvironmentalChangesDisplay } from "@/lib/types/data-collection.types"
import { FloatingTextarea } from "@/components/custom/FloatingTextarea"
import { PremiumSwitch } from "@/components/custom/PremiumSwitch"
import { GroupedSelect } from "@/components/custom/GroupedSelect"
import { Button } from "@/components/custom/Button"
import { useModulePermissions } from "@/lib/hooks/use-module-permissions"
import { PermissionModule } from "@/lib/utils/permissions-new"
import { isDailyAveragePercentPending, isValidDailyAveragePercent } from "@/lib/utils/daily-average-percent"
import { hasRecordedTimeSamplingResult, isTimeSamplingConfigPending } from "@/lib/utils/baseline-time-sampling-config"

import { useUnsavedChangesGuard } from "@/lib/hooks/use-unsaved-changes-guard"
import { usePeriodCatalog } from "@/lib/modules/client-service-plan/hooks/use-period-catalog"
import { useTeachingProcedureCatalog } from "@/lib/modules/client-service-plan/hooks/use-teaching-procedure-catalog"
import { useClientById } from "@/lib/modules/clients/hooks/use-client-by-id"
import {
  BaselinesTabContent,
  createEmptyBaseline,
  timeSamplingDefaults,
  type BaselineRow,
} from "./BaselinesTabContent"
import { ObjectivesTabContent, inferObjetiveType } from "./ObjectivesTabContent"
import { periodNameToUnitOfTime } from "./datasheets/rate-datasheet.types"
import type { ObjectiveRow } from "./ObjectiveFormModal"

import {
  deleteClientItemLevel,
  getClientCategoryDataCollection,
  getClientItemDataCollection,
  patchClientItemEnvironmentalChanges,
  upsertClientItemDataCollection,
} from "@/lib/modules/client-service-plan/services/client-data-collection.service"

import {
  createClientDataCollectionFormSchema,
  formatClientDataCollectionValidationAlert,
  type ClientDataCollectionFormValues,
} from "@/lib/schemas/client-data-collection-form.schema"

import {
  SERVICE_PLAN_UNIT_OF_TIME_OPTIONS,
  SERVICE_PLAN_VALUE_TYPE_OPTIONS,
  ServicePlanUnitOfTime,
  ServicePlanValueType,
  typeRequiresWeeklyDaily,
  typeRequiresUnitOfTime,
  typeRequiresBaselineSessionDuration,
  typeShowsSuggestedRecordings,
  typeUsesItemUnitInBaseline,
  typeRequiresInterval,
  typeRequiresDailyAndWeekly,
  typeHasCumulativeValueToggles,
  typeIsMeasurementLog,
} from "@/lib/modules/service-plans/constants/data-collection.constants"

import { useTypeEventCatalog } from "@/lib/modules/service-plans/hooks/use-type-event-catalog"
import { useUnitMeasurementCatalog } from "@/lib/modules/service-plans/hooks/use-unit-measurement-catalog"
import { useDatasetsCatalog } from "@/lib/modules/service-plans/hooks/use-datasets-catalog"

import {
  DEFAULT_CHART_CONFIG,
  pruneChartDatasetConfigs,
  type ChartConfig,
} from "@/lib/modules/service-plans/constants/chart.constants"

import type {
  DataCollectionConfig,
  DataCollectionLevel,
  ItemDataCollectionConfig,
  DataCollectionType,
  HypothesizedFunction,
  ObjetiveType,
} from "@/lib/types/data-collection.types"
import { timeSamplingFieldLabels } from "@/lib/modules/data-collection-chart/time-sampling"

// ---------------------------------------------------------------------------
// Helpers (shared with modal)
// ---------------------------------------------------------------------------

/**
 * Layout (lg 4 cols): Type + Weekly (1 c/u), Hypothesized Function (2 cols),
 * Teaching Procedure a ancho completo debajo. Misma grilla que el resto del form.
 */

function resolveChartConfig(chart?: ChartConfig): ChartConfig {
  if (!chart) return DEFAULT_CHART_CONFIG
  return pruneChartDatasetConfigs({
    ...DEFAULT_CHART_CONFIG,
    ...chart,
    xAxis: { ...DEFAULT_CHART_CONFIG.xAxis, ...chart.xAxis },
    yAxis: { ...DEFAULT_CHART_CONFIG.yAxis, ...chart.yAxis },
    objectives: { ...DEFAULT_CHART_CONFIG.objectives!, ...(chart.objectives ?? {}) },
    datasetConfigs: { ...(chart.datasetConfigs ?? {}) },
  })
}

function stripPersistedLevelIds(config: DataCollectionConfig): DataCollectionConfig {
  return { ...config, levels: config.levels.map(({ recordId: _r, ...l }) => l) }
}

/** Build form defaults with type-conditional fields already cleaned (matches UI). */
function buildItemFormValues(
  config: DataCollectionConfig,
  itemConfig: ItemDataCollectionConfig | null,
  typeName: string,
  typeGroup: string,
): ClientDataCollectionFormValues {
  const values: ClientDataCollectionFormValues = {
    type: config.type ?? "",
    weeklyDailyValue: config.weeklyDailyValue ?? ServicePlanValueType.TOTAL,
    dailyValue: config.dailyValue ?? ServicePlanValueType.TOTAL,
    unitMeasurementCatalogId: config.unitMeasurementCatalogId ?? "",
    intervalLength: config.intervalLength ?? 30,
    unitOfTime: config.unitOfTime ?? ServicePlanUnitOfTime.SECONDS,
    suggestedNumberOfRecordings: config.suggestedNumberOfRecordings ?? 10,
    cumulative: config.cumulative ?? false,
    levels: config.levels ?? [],
    topography: itemConfig?.topography ?? "",
    procedures: itemConfig?.procedures ?? "",
    active: itemConfig?.active ?? true,
    chart: resolveChartConfig(config.chart),
  }

  if (
    !typeRequiresWeeklyDaily(typeName) &&
    !typeRequiresDailyAndWeekly(typeName) &&
    !typeIsMeasurementLog(typeName)
  ) {
    values.weeklyDailyValue = undefined
  }
  if (!typeRequiresDailyAndWeekly(typeName) && !typeIsMeasurementLog(typeName)) {
    values.dailyValue = undefined
  }
  if (!typeIsMeasurementLog(typeName)) {
    values.unitMeasurementCatalogId = undefined
  }
  if (!typeRequiresInterval(typeGroup)) {
    values.intervalLength = undefined
  }
  if (!typeRequiresInterval(typeGroup) && !typeRequiresDailyAndWeekly(typeName)) {
    values.suggestedNumberOfRecordings = undefined
  }
  if (
    !typeRequiresUnitOfTime(typeName) &&
    !typeRequiresDailyAndWeekly(typeName) &&
    !typeRequiresInterval(typeGroup)
  ) {
    values.unitOfTime = undefined
  }
  if (!typeHasCumulativeValueToggles(typeGroup)) {
    values.cumulative = undefined
  }

  return values
}

function snapshotRows<T extends { localId: string }>(rows: T[]): string {
  return JSON.stringify(rows.map(({ localId: _id, ...rest }) => rest))
}

/** Objectives: closedBy / needsReview are backend-owned (a review is saved on its own), not unsaved edits */
function snapshotObjectiveRows(rows: ObjectiveRow[]): string {
  return snapshotRows(rows.map(({ closedBy: _c, needsReview: _n, ...rest }) => rest))
}

/**
 * Los multi-selects guardan una lista, así que el dirty-check compara contenido y
 * no referencia. Ordenada: reordenar la selección no es un cambio para el backend,
 * que reemplaza la colección completa.
 */
function snapshotSelection(values: readonly string[]): string {
  return [...values].sort().join("|")
}

function fromISO(d: string): string {
  if (!d) return ""
  return d.includes("T") ? d.split("T")[0] : d
}

function toISO(d: string): string {
  if (!d) return ""
  return d.includes("T") ? d : `${d}T00:00:00.000Z`
}

function FieldErrorText({ message }: { message?: string }) {
  if (!message) return null
  return <p className="text-xs font-medium text-red-600">{message}</p>
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface ItemDetailPanelProps {
  categoryId: string
  /** Id del catálogo global de categorías; decide el sentido de los objectives */
  categoryCatalogId?: string
  categoryName: string
  clientServicePlanCategoryItemId: string
  itemName: string
  onBack: () => void
  onSaved: () => void
  onDirtyChange?: (dirty: boolean) => void
}

export function ItemDetailPanel({
  categoryId,
  categoryCatalogId,
  categoryName,
  clientServicePlanCategoryItemId,
  itemName,
  onBack,
  onSaved,
  onDirtyChange,
}: ItemDetailPanelProps) {
  const { canCreate, canEdit } = useModulePermissions(PermissionModule.CLIENT_SERVICE_PLAN)
  const isReadOnly = !canEdit
  const params = useParams()
  const clientId = typeof params?.id === "string" ? params.id : null
  const { client } = useClientById(clientId)
  const clientFirstName = client?.firstName?.trim() || undefined

  // --- State ---
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [config, setConfig] = useState<DataCollectionConfig | null>(null)
  const [itemConfig, setItemConfig] = useState<ItemDataCollectionConfig | null>(null)
  const [baselines, setBaselines] = useState<BaselineRow[]>([])
  const [objectives, setObjectives] = useState<ObjectiveRow[]>([])
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [teachingProcedures, setTeachingProcedures] = useState<string[]>([])
  const [hypothesizedFunctions, setHypothesizedFunctions] = useState<HypothesizedFunction[]>([])
  const [envChanges, setEnvChanges] = useState<EnvironmentalChangesDisplay>(
    DEFAULT_ENVIRONMENTAL_CHANGES,
  )
  const [objetiveType, setObjetiveType] = useState<ObjetiveType | null>(null)

  // --- Catalogs ---
  const { selectOptions: teachingProcedureOptions, isLoading: isLoadingTeachingProcedures } = useTeachingProcedureCatalog()
  const { items: periodCatalog } = usePeriodCatalog()
  const periodSelectOptions = useMemo(
    () => periodCatalog.map((p) => ({ value: p.id, label: p.name })),
    [periodCatalog]
  )
  const periodMap = useMemo(
    () => new Map(periodCatalog.map((p) => [p.id, p.name])),
    [periodCatalog]
  )
  const { groups: typeGroups, itemsMap: typeItemsMap, isLoading: isLoadingCatalog } =
    useTypeEventCatalog()
  const { entries: datasetCatalogEntries } = useDatasetsCatalog(true)
  const datasetNameById = useMemo(
    () => Object.fromEntries(datasetCatalogEntries.map((e) => [e.id, e.name])),
    [datasetCatalogEntries]
  )

  const formSchema = useMemo(
    () =>
      createClientDataCollectionFormSchema(
        "item",
        (typeId) => {
          const item = typeItemsMap.get(typeId)
          return { name: item?.name ?? "", group: item?.group ?? "" }
        },
        (datasetId) => datasetNameById[datasetId] ?? "Dataset",
        categoryName,
      ),
    [typeItemsMap, datasetNameById, categoryName]
  )

  // --- Form ---

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    getValues,
    formState: { errors, isDirty: isFormDirty },
  } = useForm<ClientDataCollectionFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      type: "",
      weeklyDailyValue: ServicePlanValueType.TOTAL,
      dailyValue: ServicePlanValueType.TOTAL,
      unitMeasurementCatalogId: "",
      intervalLength: 30,
      unitOfTime: ServicePlanUnitOfTime.SECONDS,
      suggestedNumberOfRecordings: 10,
      cumulative: false,
      levels: [],
      topography: "",
      procedures: "",
      active: true,
      chart: DEFAULT_CHART_CONFIG,
    },
  })

  // --- Load config ---
  const loadConfig = useCallback(async () => {
    setIsLoading(true)
    setInitialized(false)
    try {
      const itemData = await getClientItemDataCollection(clientServicePlanCategoryItemId)
      if (itemData) {
        setItemConfig(itemData)
        setConfig(itemData)
        setTeachingProcedures(itemData.teachingProcedureIds)
        setHypothesizedFunctions(itemData.hypothesizedFunctions)
        setEnvChanges(itemData.environmentalChanges)
        setObjetiveType(itemData.objetiveType ?? null)
        setBaselines(
          (itemData.baselines ?? []).map((b) => ({
            localId: crypto.randomUUID(),
            recordId: b.recordId,
            date: fromISO(b.date),
            value: b.value != null ? String(b.value) : "",
            periodCatalogId: b.periodCatalogId,
            sessionDuration: b.sessionDuration != null ? String(b.sessionDuration) : "",
            intervalLength: b.intervalLength != null ? String(b.intervalLength) : undefined,
            unitOfTime: b.unitOfTime ?? undefined,
            suggestedNumberOfRecordings: b.suggestedNumberOfRecordings != null ? String(b.suggestedNumberOfRecordings) : undefined,
            dailyAveragePercent: b.dailyAveragePercent,
            loadedDailyAveragePercent: b.dailyAveragePercent,
            loadedIntervalLength: b.intervalLength != null ? String(b.intervalLength) : undefined,
            loadedUnitOfTime: b.unitOfTime ?? undefined,
            loadedSuggestedNumberOfRecordings: b.suggestedNumberOfRecordings != null ? String(b.suggestedNumberOfRecordings) : undefined,
            comments: b.environmentalChanges ?? b.comments ?? "",
            show: b.show,
          }))
        )
        setObjectives(
          (itemData.objectives ?? []).map((o) => ({
            localId: crypto.randomUUID(),
            recordId: o.recordId,
            name: o.name,
            startDate: fromISO(o.startDate),
            estimatedEndDate: fromISO(o.estimatedEndDate),
            endDate: fromISO(o.endDate),
            operatorSmartCriteria: o.operatorSmartCriteria,
            valueSmartCriteria: String(o.valueSmartCriteria),
            periodSmartCriteriaCatalogId: o.periodSmartCriteriaCatalogId,
            valueDuration: String(o.valueDuration),
            periodDurationCatalogId: o.periodDurationCatalogId,
            closedBy: o.closedBy,
            needsReview: o.needsReview,
          }))
        )
      } else {
        const catData = await getClientCategoryDataCollection(categoryId)
        const fallback: DataCollectionConfig = { type: "", levels: [] }
        setConfig(catData ? stripPersistedLevelIds(catData) : fallback)
        setItemConfig(null)
        setTeachingProcedures([])
        setHypothesizedFunctions([])
        setEnvChanges(DEFAULT_ENVIRONMENTAL_CHANGES)
        setObjetiveType(null)
        setBaselines([])
        setObjectives([])
      }
    } catch {
      toast.error("Unable to load configuration", {
        description: "Failed to load data collection configuration.",
      })
    } finally {
      setIsLoading(false)
    }
  }, [clientServicePlanCategoryItemId, categoryId])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  // --- Dirty state tracking ---
  const baselinesSnapshotRef = useRef("")
  const objectivesSnapshotRef = useRef("")
  const teachingProceduresSnapshotRef = useRef("")
  const hypothesizedFunctionsSnapshotRef = useRef("")
  const envChangesSnapshotRef = useRef("")

  // While false, hasUnsavedChanges stays false (no footer flash on enter).
  const [initialized, setInitialized] = useState(false)
  const baselinesRef = useRef(baselines)
  const objectivesRef = useRef(objectives)
  const teachingProceduresRef = useRef(teachingProcedures)
  const hypothesizedFunctionsRef = useRef(hypothesizedFunctions)
  const envChangesRef = useRef(envChanges)
  baselinesRef.current = baselines
  objectivesRef.current = objectives
  teachingProceduresRef.current = teachingProcedures
  hypothesizedFunctionsRef.current = hypothesizedFunctions
  envChangesRef.current = envChanges

  const catalogsReady = !isLoadingCatalog && !isLoadingTeachingProcedures

  // Single bootstrap: reset form to final defaults only when config + catalogs are ready,
  // then snapshot baselines/objectives and enable dirty tracking after child mounts settle.
  useEffect(() => {
    if (isLoading || !config || !catalogsReady) {
      setInitialized(false)
      return
    }

    const typeItem = typeItemsMap.get(config.type ?? "")
    const values = buildItemFormValues(
      config,
      itemConfig,
      typeItem?.name ?? "",
      typeItem?.group ?? "",
    )

    reset(values)
    baselinesSnapshotRef.current = snapshotRows(baselinesRef.current)
    objectivesSnapshotRef.current = snapshotObjectiveRows(objectivesRef.current)
    teachingProceduresSnapshotRef.current = snapshotSelection(teachingProceduresRef.current)
    hypothesizedFunctionsSnapshotRef.current = snapshotSelection(hypothesizedFunctionsRef.current)
    envChangesSnapshotRef.current = JSON.stringify(envChangesRef.current)
    setInitialized(false)

    let cancelled = false
    let raf2 = 0
    // Wait 2 frames so Controllers/Selects can mount against these defaults
    // without counting as dirty, then re-baseline and enable tracking.
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (cancelled) return
        reset(getValues())
        baselinesSnapshotRef.current = snapshotRows(baselinesRef.current)
        objectivesSnapshotRef.current = snapshotObjectiveRows(objectivesRef.current)
        teachingProceduresSnapshotRef.current = snapshotSelection(teachingProceduresRef.current)
        hypothesizedFunctionsSnapshotRef.current = snapshotSelection(hypothesizedFunctionsRef.current)
        envChangesSnapshotRef.current = JSON.stringify(envChangesRef.current)
        setInitialized(true)
      })
    })

    return () => {
      cancelled = true
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      setInitialized(false)
    }
  }, [
    isLoading,
    config,
    itemConfig,
    catalogsReady,
    typeItemsMap,
    reset,
    getValues,
  ])

  const hasBaselineChanges = useMemo(() => {
    if (!initialized) return false
    return snapshotRows(baselines) !== baselinesSnapshotRef.current
  }, [baselines, initialized])

  const hasObjectiveChanges = useMemo(() => {
    if (!initialized) return false
    return snapshotObjectiveRows(objectives) !== objectivesSnapshotRef.current
  }, [objectives, initialized])

  const hasTeachingProcedureChanges =
    initialized && snapshotSelection(teachingProcedures) !== teachingProceduresSnapshotRef.current

  const hasHypothesizedFunctionChanges =
    initialized &&
    snapshotSelection(hypothesizedFunctions) !== hypothesizedFunctionsSnapshotRef.current

  const hasEnvChangesChanges =
    initialized && JSON.stringify(envChanges) !== envChangesSnapshotRef.current

  const hasUnsavedChanges =
    initialized &&
    (isFormDirty ||
      hasBaselineChanges ||
      hasObjectiveChanges ||
      hasTeachingProcedureChanges ||
      hasHypothesizedFunctionChanges ||
      hasEnvChangesChanges)

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges)
  }, [hasUnsavedChanges, onDirtyChange])

  // Ref to store the form element for programmatic submission
  const formRef = useRef<HTMLFormElement>(null)

  // Guard navigation when dirty
  const { guard: guardedNavigate } = useUnsavedChangesGuard({
    isDirty: hasUnsavedChanges,
    onSave: () => {
      // Save, then the submit handler navigates away
      formRef.current?.requestSubmit()
    },
  })

  // --- Watched values ---
  const watchedType = watch("type")
  const watchedUnitOfTime = watch("unitOfTime")

  const resolvedType = useMemo(() => {
    const item = typeItemsMap.get(watchedType)
    return { name: item?.name ?? "", group: item?.group ?? "" }
  }, [watchedType, typeItemsMap])

  const isMeasurementLogType = typeIsMeasurementLog(resolvedType.name)
  const needsSessionDuration = typeRequiresBaselineSessionDuration(resolvedType.name)

  // Time-sampling: cada día de baseline lleva su propia configuración (por defecto la del Type)
  const watchedIntervalLength = watch("intervalLength")
  const watchedSuggestedRecordings = watch("suggestedNumberOfRecordings")
  const timeSampling = useMemo(
    () =>
      typeRequiresInterval(resolvedType.group)
        ? {
            intervalLength: watchedIntervalLength ?? 30,
            unitOfTime: watchedUnitOfTime ?? ServicePlanUnitOfTime.SECONDS,
            suggestedNumberOfRecordings: watchedSuggestedRecordings ?? 10,
            labels: timeSamplingFieldLabels(resolvedType.name),
          }
        : undefined,
    [resolvedType.group, resolvedType.name, watchedIntervalLength, watchedUnitOfTime, watchedSuggestedRecordings],
  )

  // Rate, Duration, Latency e Interresponse time: el baseline usa la Unit of time del item.
  // Todas las filas (también las ya guardadas) siguen la unidad elegida arriba; `id` es el
  // Period equivalente del catálogo, que es lo que el contrato del baseline todavía pide.
  const rateUnit = useMemo(() => {
    if (!typeUsesItemUnitInBaseline(resolvedType.name) || !watchedUnitOfTime) return undefined
    const label = SERVICE_PLAN_UNIT_OF_TIME_OPTIONS.find((o) => o.value === watchedUnitOfTime)?.label
    if (!label) return undefined
    const match = periodCatalog.find((p) => periodNameToUnitOfTime(p.name) === watchedUnitOfTime)
    return { id: match?.id ?? "", label, unit: watchedUnitOfTime }
  }, [resolvedType.name, watchedUnitOfTime, periodCatalog])

  // Lo que ven los objetivos (prefill del Period desde el último baseline) también sigue la unidad de arriba
  const baselinesWithItemUnit = useMemo(
    () => (rateUnit?.id ? baselines.map((b) => ({ ...b, periodCatalogId: rateUnit.id })) : baselines),
    [baselines, rateUnit],
  )

  const { groups: unitMeasurementGroups, isLoading: isLoadingUnitMeasurement } =
    useUnitMeasurementCatalog(isMeasurementLogType)

  // Clear conditional fields only when the user changes type (after init).
  // Initial cleanup is done inside buildItemFormValues to keep defaults in sync.
  const prevTypeRef = useRef<string | null>(null)
  useEffect(() => {
    if (!initialized) {
      prevTypeRef.current = watchedType
      return
    }
    if (prevTypeRef.current === watchedType) return
    prevTypeRef.current = watchedType

    const opts = { shouldDirty: true } as const
    const currentValues = getValues()
    if (
      !typeRequiresWeeklyDaily(resolvedType.name) &&
      !typeRequiresDailyAndWeekly(resolvedType.name) &&
      !typeIsMeasurementLog(resolvedType.name)
    ) {
      setValue("weeklyDailyValue", undefined, opts)
    } else if (!currentValues.weeklyDailyValue) {
      setValue("weeklyDailyValue", ServicePlanValueType.TOTAL, opts)
    }
    if (!typeRequiresDailyAndWeekly(resolvedType.name) && !typeIsMeasurementLog(resolvedType.name)) {
      setValue("dailyValue", undefined, opts)
    } else if (!currentValues.dailyValue) {
      setValue("dailyValue", ServicePlanValueType.TOTAL, opts)
    }
    if (!typeIsMeasurementLog(resolvedType.name)) {
      setValue("unitMeasurementCatalogId", undefined, opts)
    }
    if (!typeRequiresInterval(resolvedType.group)) {
      setValue("intervalLength", undefined, opts)
    } else if (currentValues.intervalLength === undefined) {
      setValue("intervalLength", 30, opts)
    }
    if (!typeRequiresInterval(resolvedType.group) && !typeRequiresDailyAndWeekly(resolvedType.name)) {
      setValue("suggestedNumberOfRecordings", undefined, opts)
    } else if (currentValues.suggestedNumberOfRecordings === undefined) {
      setValue("suggestedNumberOfRecordings", 10, opts)
    }
    if (
      !typeRequiresUnitOfTime(resolvedType.name) &&
      !typeRequiresDailyAndWeekly(resolvedType.name) &&
      !typeRequiresInterval(resolvedType.group)
    ) {
      setValue("unitOfTime", undefined, opts)
    } else if (!currentValues.unitOfTime) {
      setValue("unitOfTime", ServicePlanUnitOfTime.SECONDS, opts)
    }
    if (!typeHasCumulativeValueToggles(resolvedType.group)) {
      setValue("cumulative", undefined, opts)
    }
  }, [watchedType, resolvedType, initialized, setValue])

  // --- Delete level ---
  const handleDeleteLevel = async (level: DataCollectionLevel) => {
    if (!level.recordId) return
    try {
      await deleteClientItemLevel(level.recordId)
      toast.success("Level removed")
    } catch {
      toast.error("Unable to delete level")
      throw new Error("Failed to delete level")
    }
  }

  // --- Handlers ---
  const [baselinesError, setBaselinesError] = useState(false)
  const handleBaselinesChange = (rows: BaselineRow[]) => {
    setBaselines(rows)
    if (baselinesError) setBaselinesError(false)
  }
  const handleObjectivesChange = (rows: ObjectiveRow[]) => setObjectives(rows)

  // --- Save ---
  const handleSave = async (values: ClientDataCollectionFormValues) => {
    if (isReadOnly) return
    // Rate: la duración de sesión (> 0) es obligatoria en las filas nuevas. Las ya guardadas
    // conservan la suya si no se toca (el backend la mantiene al editar).
    const missingSessionDuration = needsSessionDuration && baselines.some(
      (b) => b.date && !b.recordId && !(Number(b.sessionDuration) > 0)
    )
    const suggestedFor = (b: BaselineRow) =>
      b.suggestedNumberOfRecordings === undefined ? timeSampling?.suggestedNumberOfRecordings ?? 0 : Number(b.suggestedNumberOfRecordings)
    // Solo se valida la configuración que se va a enviar (filas nuevas o cambiadas)
    const invalidTimeSampling = !!timeSampling && baselines.some(
      (b) =>
        b.date &&
        isTimeSamplingConfigPending(b) &&
        !(Number(b.intervalLength || timeSampling.intervalLength) > 0 && suggestedFor(b) > 0)
    )
    // El backend no permite cambiar la configuración de un día con resultado sin reiniciarlo antes
    const recordedConfigChanged = !!timeSampling && baselines.some(
      (b) => b.date && isTimeSamplingConfigPending(b) && hasRecordedTimeSamplingResult(b)
    )
    // El porcentaje es obligatorio en las filas nuevas y en las que el analista cambió; un legado sin
    // porcentaje puede guardarse mientras no se toque
    const invalidDailyAverage = !!timeSampling && baselines.some(
      (b) => b.date && isDailyAveragePercentPending(b) && !isValidDailyAveragePercent(b.dailyAveragePercent)
    )
    // Un día ya registrado no puede tener más "+" que intervalos configurados para ese día
    const exceedsRecorded = !!timeSampling && baselines.some(
      (b) => b.date && b.value !== "" && Number(b.value) > suggestedFor(b)
    )
    if (invalidTimeSampling) {
      setBaselinesError(true)
      const labels = timeSamplingFieldLabels(resolvedType.name)
      toast.error(`${labels.intervalLength} and ${labels.recordings} are required in each baseline`)
      return
    }
    // A day saved with a value but without its own interval setup (recorded before the item used
    // Time Sampling, or a legacy row): its value can't be checked against N, and backend won't
    // let a day with a result take a new setup. The only way out is to add that day again.
    const dayWithoutSetup = timeSampling
      ? baselines.find(
          (b) =>
            b.date &&
            b.recordId &&
            (b.value ?? "").trim() !== "" &&
            !(b.loadedIntervalLength ?? "").trim() &&
            !(b.loadedSuggestedNumberOfRecordings ?? "").trim() &&
            (Number(b.value) > suggestedFor(b) || isTimeSamplingConfigPending(b))
        )
      : undefined
    if (dayWithoutSetup) {
      setBaselinesError(true)
      toast.error(`The ${dayWithoutSetup.date} baseline has no interval setup of its own`, {
        description: `It was saved with a value of ${dayWithoutSetup.value} but without its own intervals, so it can't be checked against ${suggestedFor(dayWithoutSetup)} intervals or take a new setup. Delete that baseline and add it again with its Daily Average %.`,
      })
      return
    }
    if (recordedConfigChanged) {
      setBaselinesError(true)
      toast.error("This day already has results", {
        description: "Reset its result before changing its interval, unit or number of recordings.",
      })
      return
    }
    if (invalidDailyAverage) {
      setBaselinesError(true)
      toast.error("Daily Average % is required", {
        description: "Enter a value from 0 to 100 with up to 2 decimals (e.g. 66,7).",
      })
      return
    }
    if (exceedsRecorded) {
      setBaselinesError(true)
      toast.error("Recorded value is above the suggested number of recordings", {
        description: "Lower the recorded value or raise the suggested number of recordings for that day.",
      })
      return
    }
    if (missingSessionDuration) {
      setBaselinesError(true)
      toast.error("Session duration is required", {
        description: "Enter a session duration greater than 0 on every new baseline.",
      })
      return
    }

    setIsSaving(true)
    try {
      const levelsPayload = (values.levels ?? []).map((l) => ({
        ...(l.recordId ? { id: l.recordId } : {}),
        label: l.label,
        description: l.description,
        value: l.value,
      }))

      const baselinesPayload = baselines
        .map((b) => ({
          ...b,
          // Filas nuevas: el Period de la unidad del item. Filas guardadas: conservan su Period.
          periodCatalogId: rateUnit
            ? b.periodCatalogId || rateUnit.id || periodCatalog[0]?.id || ""
            : b.periodCatalogId || (timeSampling ? periodCatalog[0]?.id ?? "" : ""),
        }))
        .filter((b) => b.date && b.periodCatalogId)
        .map((b) => ({
          recordId: b.recordId,
          date: toISO(b.date),
          // Time-sampling: el resultado lo maneja la datasheet (/values). Una fila guardada no se
          // sobrescribe desde aquí (undefined); una nueva nace sin registrar (null), no como cero.
          value: timeSampling
            ? (b.recordId ? undefined : b.value === "" ? null : Number(b.value))
            : Number(b.value) || 0,
          periodCatalogId: b.periodCatalogId,
          // Rate: cada fila conserva su unidad guardada; las nuevas usan la del item
          ...(rateUnit && b.unitOfTime ? { unitOfTime: b.unitOfTime } : {}),
          sessionDuration: needsSessionDuration && b.sessionDuration !== "" ? Number(b.sessionDuration) : undefined,
          ...(timeSampling
            ? {
                // Configuración: solo si la fila es nueva o cambió; un día guardado sin cambios conserva la suya
                ...(isTimeSamplingConfigPending(b)
                  ? {
                      intervalLength: Number(b.intervalLength || timeSampling.intervalLength),
                      unitOfTime: b.unitOfTime || timeSampling.unitOfTime,
                      suggestedNumberOfRecordings: suggestedFor(b),
                    }
                  : {}),
                // Solo se envía si es nuevo o cambió: un porcentaje guardado sin tocar conserva su origen
                ...(isDailyAveragePercentPending(b) ? { dailyAveragePercent: (b.dailyAveragePercent ?? "").trim() } : {}),
              }
            : {}),
          environmentalChanges: b.comments,
          show: b.show,
        }))

      const objectivesPayload = objectives
        .filter((o) => o.name.trim())
        .map((o) => ({
          recordId: o.recordId,
          name: o.name,
          startDate: toISO(o.startDate),
          estimatedEndDate: toISO(o.estimatedEndDate),
          endDate: toISO(o.endDate),
          operatorSmartCriteria: o.operatorSmartCriteria,
          valueSmartCriteria: Number(o.valueSmartCriteria) || 0,
          periodSmartCriteriaCatalogId: o.periodSmartCriteriaCatalogId,
          valueDuration: Number(o.valueDuration) || 0,
          periodDurationCatalogId: o.periodDurationCatalogId,
        }))

      await upsertClientItemDataCollection({
        clientServicePlanCategoryItemId,
        name: itemName,
        teachingProcedureIds: teachingProcedures,
        hypothesizedFunctions,
        objetiveType: objetiveType ?? inferObjetiveType(objectives),
        type: values.type as DataCollectionType,
        weeklyDailyValue: values.weeklyDailyValue,
        dailyValue: values.dailyValue,
        unitMeasurementCatalogId: values.unitMeasurementCatalogId,
        levels: levelsPayload,
        intervalLength: values.intervalLength,
        unitOfTime: values.unitOfTime,
        suggestedNumberOfRecordings: values.suggestedNumberOfRecordings,
        cumulative: values.cumulative,
        topography: values.topography ?? "",
        procedures: values.procedures ?? "",
        active: values.active ?? true,
        chart: values.chart,
        baselines: baselinesPayload,
        objectives: objectivesPayload,
      })

      /*
       * Va por su propio endpoint (contrato 2026-09-07) y toca sólo esos dos
       * campos, así que se guarda después del nivel y sin riesgo de pisarlo. Sólo
       * se llama si cambió: es una escritura de más en cada guardado, si no.
       */
      if (hasEnvChangesChanges) {
        await patchClientItemEnvironmentalChanges(clientServicePlanCategoryItemId, envChanges)
      }

      // Reset dirty state BEFORE navigating away
      // Lo guardado pasa a ser la referencia para detectar cambios en el siguiente guardado
      setBaselines((prev) =>
        prev.map((r) => ({
          ...r,
          loadedIntervalLength: r.intervalLength,
          loadedUnitOfTime: r.unitOfTime,
          loadedSuggestedNumberOfRecordings: r.suggestedNumberOfRecordings,
          loadedDailyAveragePercent: r.dailyAveragePercent ?? "",
        }))
      )
      baselinesSnapshotRef.current = snapshotRows(baselines)
      objectivesSnapshotRef.current = snapshotObjectiveRows(objectives)
      teachingProceduresSnapshotRef.current = snapshotSelection(teachingProcedures)
      hypothesizedFunctionsSnapshotRef.current = snapshotSelection(hypothesizedFunctions)
      envChangesSnapshotRef.current = JSON.stringify(envChanges)
      reset(values)

      toast.success("Item configuration saved")
      onSaved()
      onBack()
    } catch {
      // API errors surfaced by global interceptor
    } finally {
      setIsSaving(false)
    }
  }

  const onSubmit = handleSubmit(
    async (data) => {
      await handleSave({
        ...data,
        chart: data.chart ? pruneChartDatasetConfigs(data.chart) : data.chart,
      })
    },
    (formErrors) => {
      const datasetLabels = Object.fromEntries(
        datasetCatalogEntries.map((e) => [e.id, e.name])
      )
      const alert = formatClientDataCollectionValidationAlert(formErrors, { datasetLabels })
      toast.error(alert.title, { description: alert.description })
    }
  )

  // --- Loading state ---
  if (isLoading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#037ECC]" />
        </div>
      </div>
    )
  }

  // --- Render ---
  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      className="rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      {/* ── Header ── */}
      <div className="border-b border-slate-100 px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => guardedNavigate(onBack)}
          disabled={isSaving}
          className="group flex items-center gap-2 text-sm font-medium text-[#037ECC] hover:text-[#025ea0] transition-colors"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          <span>{categoryName}</span>
          <span className="text-slate-400">/</span>
          <span className="text-slate-700 truncate max-w-[60vw] sm:max-w-70">{itemName}</span>
        </button>
        <Controller
          name="active"
          control={control}
          render={({ field }) => (
            <PremiumSwitch
              label="Status"
              description={field.value ? "Active" : "Inactive"}
              checked={field.value ?? true}
              onCheckedChange={field.onChange}
              variant="success"
              disabled={isReadOnly}
            />
          )}
        />
      </div>

      {/* ── Content ── */}
      <div className="px-6 py-5 space-y-5">
        {/* Type + campos condicionales + Function (2 cols) + Teaching (full) + Description */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Type — always first */}
          <div className="space-y-1">
            <Controller
              name="type"
              control={control}
              render={({ field }) => (
                <GroupedSelect
                  label="Type"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  groups={typeGroups}
                  hasError={!!errors.type}
                  searchable
                  required
                  disabled={isReadOnly || isLoadingCatalog}
                />
              )}
            />
            <FieldErrorText message={errors.type?.message} />
          </div>

          {/* Frequency → Weekly / Daily value */}
          {typeRequiresWeeklyDaily(resolvedType.name) &&
            !typeRequiresUnitOfTime(resolvedType.name) && (
              <div className="space-y-1">
                <Controller
                  name="weeklyDailyValue"
                  control={control}
                  render={({ field }) => (
                    <FloatingSelect
                      label="Weekly / Daily Value"
                      value={field.value ?? ServicePlanValueType.TOTAL}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={SERVICE_PLAN_VALUE_TYPE_OPTIONS}
                      hasError={!!errors.weeklyDailyValue}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.weeklyDailyValue?.message} />
              </div>
            )}

          {/* Rate → Unit of time + Weekly value */}
          {typeRequiresUnitOfTime(resolvedType.name) && (
            <>
              <div className="space-y-1">
                <Controller
                  name="unitOfTime"
                  control={control}
                  render={({ field }) => (
                    <FloatingSelect
                      label="Unit of time"
                      value={field.value ?? ServicePlanUnitOfTime.SECONDS}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={SERVICE_PLAN_UNIT_OF_TIME_OPTIONS}
                      hasError={!!errors.unitOfTime}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.unitOfTime?.message} />
              </div>
              <div className="space-y-1">
                <Controller
                  name="weeklyDailyValue"
                  control={control}
                  render={({ field }) => (
                    <FloatingSelect
                      label="Weekly value"
                      value={field.value ?? ServicePlanValueType.TOTAL}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={SERVICE_PLAN_VALUE_TYPE_OPTIONS}
                      hasError={!!errors.weeklyDailyValue}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.weeklyDailyValue?.message} />
              </div>
            </>
          )}

          {/* Measurement log */}
          {isMeasurementLogType && (
            <>
              <div className="space-y-1">
                <Controller
                  name="unitMeasurementCatalogId"
                  control={control}
                  render={({ field }) => (
                    <GroupedSelect
                      label="Unit of Measurement"
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      groups={unitMeasurementGroups}
                      hasError={!!errors.unitMeasurementCatalogId}
                      searchable
                      required
                      disabled={isReadOnly || isLoadingUnitMeasurement}
                    />
                  )}
                />
                <FieldErrorText message={errors.unitMeasurementCatalogId?.message} />
              </div>
              <div className="space-y-1">
                <Controller
                  name="dailyValue"
                  control={control}
                  render={({ field }) => (
                    <FloatingSelect
                      label="Daily value"
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={SERVICE_PLAN_VALUE_TYPE_OPTIONS}
                      hasError={!!errors.dailyValue}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.dailyValue?.message} />
              </div>
              <div className="space-y-1">
                <Controller
                  name="weeklyDailyValue"
                  control={control}
                  render={({ field }) => (
                    <FloatingSelect
                      label="Weekly value"
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={SERVICE_PLAN_VALUE_TYPE_OPTIONS}
                      hasError={!!errors.weeklyDailyValue}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.weeklyDailyValue?.message} />
              </div>
            </>
          )}

          {/* Duration / Response latency / Interresponse time */}
          {typeRequiresDailyAndWeekly(resolvedType.name) && (
            <>
              <div className="space-y-1">
                <Controller
                  name="unitOfTime"
                  control={control}
                  render={({ field }) => (
                    <FloatingSelect
                      label="Unit of time"
                      value={field.value ?? ServicePlanUnitOfTime.SECONDS}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={SERVICE_PLAN_UNIT_OF_TIME_OPTIONS}
                      hasError={!!errors.unitOfTime}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.unitOfTime?.message} />
              </div>
              {typeShowsSuggestedRecordings(resolvedType.name) && (
              <div className="space-y-1">
                <Controller
                  name="suggestedNumberOfRecordings"
                  control={control}
                  render={({ field }) => (
                    <FloatingInput
                      label="Suggested number of recordings"
                      value={String(field.value ?? "")}
                      onChange={(v) => field.onChange(v === "" ? undefined : Number(v))}
                      onBlur={field.onBlur}
                      type="number"
                      inputMode="numeric"
                      hasError={!!errors.suggestedNumberOfRecordings}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.suggestedNumberOfRecordings?.message} />
              </div>
              )}
              <div className="space-y-1">
                <Controller
                  name="dailyValue"
                  control={control}
                  render={({ field }) => (
                    <FloatingSelect
                      label="Daily value"
                      value={field.value ?? ServicePlanValueType.TOTAL}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={SERVICE_PLAN_VALUE_TYPE_OPTIONS}
                      hasError={!!errors.dailyValue}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.dailyValue?.message} />
              </div>
              <div className="space-y-1">
                <Controller
                  name="weeklyDailyValue"
                  control={control}
                  render={({ field }) => (
                    <FloatingSelect
                      label="Weekly value"
                      value={field.value ?? ServicePlanValueType.TOTAL}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={SERVICE_PLAN_VALUE_TYPE_OPTIONS}
                      hasError={!!errors.weeklyDailyValue}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.weeklyDailyValue?.message} />
              </div>
            </>
          )}

          {/* Interval (time-sampling) */}
          {typeRequiresInterval(resolvedType.group) && (
            <>
              <div className="space-y-1">
                <Controller
                  name="intervalLength"
                  control={control}
                  render={({ field }) => (
                    <FloatingNumberStepper
                      label={timeSamplingFieldLabels(resolvedType.name).intervalLength}
                      value={field.value ?? 30}
                      onChange={field.onChange}
                      min={1}
                      max={9999}
                      hasError={!!errors.intervalLength}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.intervalLength?.message} />
              </div>
              <div className="space-y-1">
                <Controller
                  name="unitOfTime"
                  control={control}
                  render={({ field }) => (
                    <FloatingSelect
                      label="Unit of time"
                      value={field.value ?? ServicePlanUnitOfTime.SECONDS}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      options={SERVICE_PLAN_UNIT_OF_TIME_OPTIONS}
                      hasError={!!errors.unitOfTime}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.unitOfTime?.message} />
              </div>
              <div className="space-y-1 sm:col-span-2 lg:col-span-2">
                <Controller
                  name="suggestedNumberOfRecordings"
                  control={control}
                  render={({ field }) => (
                    <FloatingInput
                      label={timeSamplingFieldLabels(resolvedType.name).recordings}
                      value={String(field.value ?? "")}
                      onChange={(v) => field.onChange(v === "" ? undefined : Number(v))}
                      onBlur={field.onBlur}
                      type="number"
                      inputMode="numeric"
                      hasError={!!errors.suggestedNumberOfRecordings}
                      disabled={isReadOnly}
                    />
                  )}
                />
                <FieldErrorText message={errors.suggestedNumberOfRecordings?.message} />
              </div>
            </>
          )}

          <div className="sm:col-span-2">
            <MultiSelect
              label="Hypothesized Function"
              value={hypothesizedFunctions}
              onChange={(values) => setHypothesizedFunctions(values as HypothesizedFunction[])}
              options={HYPOTHESIZED_FUNCTION_OPTIONS}
              tone="neutral"
              placeholder="Select functions"
              disabled={isReadOnly}
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <MultiSelect
              label="Teaching Procedure"
              value={teachingProcedures}
              onChange={setTeachingProcedures}
              options={teachingProcedureOptions}
              searchable
              disabled={isReadOnly || isLoadingTeachingProcedures}
              tone="neutral"
              placeholder="Select teaching procedures"
              searchPlaceholder="Search teaching procedures..."
            />
          </div>

          {/*
            Cómo se ven los environmental changes en la gráfica de este item.
            Es una preferencia de lectura del proveedor, no parte del método de
            captura, así que va al final y con su propia explicación.
          */}
          <div className="space-y-1 sm:col-span-2 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Environmental changes on the chart
              </p>
              <p className="mt-1 text-xs text-slate-500">
                How each environmental change is shown on this item’s chart.
              </p>

              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="w-full sm:max-w-[320px]">
                  <FloatingSelect
                    label="Show on the chart as"
                    value={envChanges.displayMode}
                    onChange={(value) =>
                      setEnvChanges((prev) => ({
                        ...prev,
                        displayMode: value as EnvironmentalChangesDisplay["displayMode"],
                      }))
                    }
                    options={ENVIRONMENTAL_CHANGES_DISPLAY_OPTIONS}
                    disabled={isReadOnly}
                  />
                </div>

                <PremiumSwitch
                  className="min-w-0 flex-1"
                  checked={envChanges.showLegendBelow}
                  onCheckedChange={(checked) =>
                    setEnvChanges((prev) => ({ ...prev, showLegendBelow: checked }))
                  }
                  label="Also list them under the chart, with their dates"
                  /* En "List below only" no hay nada dibujado arriba: apagar el
                     listado dejaría los cambios sin ninguna representación. */
                  disabled={isReadOnly || envChanges.displayMode === "LIST_ONLY"}
                />
              </div>

              {envChanges.displayMode === "LABEL" && (
                <p className="mt-3 text-xs text-slate-500">
                  Each change gets a tag on the chart — EC1, EC2… — and the list underneath
                  says what each one was.
                </p>
              )}
              {envChanges.displayMode === "LIST_ONLY" && (
                <p className="mt-3 text-xs text-slate-500">
                  Nothing is drawn on the chart, so the list stays on.
                </p>
              )}
            </div>
          </div>

          {/* Description — full width row */}
          <div className="space-y-1 sm:col-span-2 lg:col-span-4">
            <Controller
              name="topography"
              control={control}
              render={({ field }) => (
                <FloatingTextarea
                  label="Description"
                  placeholder="Reason for this program"
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  hasError={!!errors.topography}
                  rows={8}
                  disabled={isReadOnly}
                />
              )}
            />
            <FieldErrorText message={errors.topography?.message} />
          </div>

          {/* Procedures — only for non-Maladaptive categories */}
          {!/maladaptive/i.test(categoryName) && (
            <div className="space-y-1 sm:col-span-2 lg:col-span-4">
              <Controller
                name="procedures"
                control={control}
                render={({ field }) => (
                  <FloatingTextarea
                    label="Procedures"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    hasError={!!errors.procedures}
                    rows={8}
                    disabled={isReadOnly}
                  />
                )}
              />
            </div>
          )}
        </div>

        {/* ── Baselines ── */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-semibold text-slate-800">
              Baselines
              {baselines.length > 0 && (
                <span className="ml-2 text-sm font-normal text-slate-500">({baselines.length})</span>
              )}
            </h3>
            {canCreate && canEdit && (
            <Button
              type="button"
              onClick={() => {
                const lastPeriod = rateUnit?.id || (baselines.length > 0 ? baselines[baselines.length - 1].periodCatalogId : "")
                handleBaselinesChange([
                  ...baselines,
                  {
                    ...createEmptyBaseline(),
                    periodCatalogId: lastPeriod,
                    ...(rateUnit ? { unitOfTime: rateUnit.unit } : {}),
                    ...(timeSampling ? timeSamplingDefaults(timeSampling) : {}),
                  },
                ])
              }}
              className="gap-1.5 text-sm h-8 px-3"
              disabled={!watchedType}
            >
              <Plus className="h-3.5 w-3.5" />
              Add baseline
            </Button>
            )}
          </div>
          <BaselinesTabContent
            baselines={baselines}
            onChange={handleBaselinesChange}
            mode="item"
            periodSelectOptions={periodSelectOptions}
            requiresSessionDuration={needsSessionDuration}
            rateUnit={rateUnit}
            timeSampling={timeSampling}
            showErrors={baselinesError}
            hideAddButton
            readOnly={!canEdit}
          />
        </div>

        {/* ── Objectives ── */}
        <ObjectivesTabContent
          objectives={objectives}
          onChange={handleObjectivesChange}
          mode="item"
          periodMap={periodMap}
          periodSelectOptions={periodSelectOptions}
          clientFirstName={clientFirstName}
          targetName={itemName}
          dataCollectionTypeName={resolvedType.name}
          categoryCatalogId={categoryCatalogId}
          categoryName={categoryName}
          unitOfTime={watchedUnitOfTime}
          intervalLength={watchedIntervalLength ?? undefined}
          numberOfIntervals={watchedSuggestedRecordings ?? undefined}
          baselines={baselinesWithItemUnit}
          externalTitle
          hideButtons
          disableActions={isReadOnly || baselines.length === 0}
          onModalChange={setIsModalOpen}
          objetiveType={objetiveType}
          onObjetiveTypeChange={setObjetiveType}
        />
      </div>

      {/* ── Fixed footer (overlays the layout Back button, hidden when modal is open) ── */}
      {!isModalOpen && (
      <div className={cn(
        "fixed bottom-0 left-0 right-0 z-60 backdrop-blur-md border-t shadow-[0_-4px_16px_rgba(0,0,0,0.08)] transition-colors duration-300",
        hasUnsavedChanges
          ? "bg-amber-50/95 border-amber-200"
          : "bg-white/95 border-gray-200"
      )}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {hasUnsavedChanges && (
              <div className="flex items-center gap-2 text-amber-700">
                <div className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                <span className="text-sm font-medium">Unsaved changes</span>
              </div>
            )}
            <div className={cn("flex w-full sm:w-auto items-center gap-3", !hasUnsavedChanges && "ml-auto")}>
              <Button
                type="button"
                variant="secondary"
                className="flex-1 sm:flex-none"
                onClick={() => guardedNavigate(onBack)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={isSaving}
                disabled={!canEdit || (!hasUnsavedChanges && !isSaving)}
                className="gap-2 flex-1 sm:flex-none"
              >
                <Save className="h-4 w-4" />
                {isSaving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </div>
      </div>
      )}
    </form>
  )
}
