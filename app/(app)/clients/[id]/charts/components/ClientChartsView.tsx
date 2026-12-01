"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { eachDayOfInterval, format } from "date-fns"
import { useRouter } from "next/navigation"
import { ClipboardList, LayoutGrid, LineChart, Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"
import { toast } from "@/lib/compat/sonner"
import {
  getClientServicePlanByClientId,
  getClientServicePlanCategories,
  getClientServicePlanCategoryItems,
} from "@/lib/modules/client-service-plan/services/client-service-plan.service"
import { useClientDataCollectionValuesByCategory } from "@/lib/modules/client-service-plan/hooks/use-client-data-collection-values-by-category"
import { useClientAppointments } from "@/lib/modules/schedules/hooks/use-client-appointments"
import { resolveChartMetricKind } from "@/lib/modules/data-collection-chart/metric"
import { useAssessments } from "@/lib/modules/assessments/hooks/use-assessments"
import { FilterOperator } from "@/lib/models/filterOperator"
import { buildFilters } from "@/lib/utils/query-filters"
import { parseLocalDate } from "@/lib/utils/date-key"
import type { AssessmentListItem } from "@/lib/types/assessment.types"
import { useCategoryLevelConfig } from "@/lib/modules/data-collection-chart/use-level-config"
import type { ClientDataCollectionRecord } from "@/lib/types/client-data-collection.types"
import { useTypeEventCatalog } from "@/lib/modules/service-plans/hooks/use-type-event-catalog"
import type {
  ClientServicePlanCategoryMappedItem,
  ClientServicePlanCategorySummary,
} from "@/lib/types/client-service-plan.types"
import { ChartInterval } from "@/lib/modules/service-plans/constants/chart.constants"

import { ChartDateRangeToolbar } from "../../configuration/components/datasheets/ChartDateRangeToolbar"
import { useChartDateRange } from "../../configuration/components/datasheets/useChartDateRange"
import { EmptyChartsCard, ReadOnlyItemChart } from "./ReadOnlyItemChart"

const NO_RECORDS: ClientDataCollectionRecord[] = []
const NO_DAYS: Date[] = []

function assessmentLabel(assessment: AssessmentListItem): string {
  const kind = assessment.assessmentType === "RE_ASSESSMENT" ? "Reassessment" : "Initial assessment"
  return assessment.createAt ? `${kind} · ${format(parseLocalDate(assessment.createAt), "MM/dd/yyyy")}` : kind
}

/**
 * Assessment view: the days from the first to the last collection the PDF uses. Days without
 * a drawn value don't get a column, so collections dated before treatment starts (left out of
 * the chart and counted in its notice) don't stretch the axis.
 */
function assessmentChartDays(records: ClientDataCollectionRecord[]): Date[] {
  const keys = records.map((r) => r.date.slice(0, 10)).sort()
  if (keys.length === 0) return NO_DAYS
  return eachDayOfInterval({ start: parseLocalDate(keys[0]), end: parseLocalDate(keys[keys.length - 1]) })
}

interface CategoryWithItems {
  category: ClientServicePlanCategorySummary
  items: ClientServicePlanCategoryMappedItem[]
}

/**
 * Todas las gráficas del cliente organizadas por tabs de categoría.
 *
 * Solo se carga (GET …/by-category-id) la categoría seleccionada; las demás
 * no disparan requests hasta que el usuario las activa.
 */
interface ClientChartsViewProps {
  clientId: string
  clientServicePlanId?: string | null
  onServicePlanResolved?: (servicePlanId: string) => void
}

export function ClientChartsView({
  clientId,
  clientServicePlanId,
  onServicePlanResolved,
}: ClientChartsViewProps) {
  const router = useRouter()
  const [groups, setGroups] = useState<CategoryWithItems[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [hasServicePlan, setHasServicePlan] = useState(true)
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null)

  const onServicePlanResolvedRef = useRef(onServicePlanResolved)
  onServicePlanResolvedRef.current = onServicePlanResolved

  const { itemsMap: typeEventMap, isLoading: isLoadingCatalog } = useTypeEventCatalog()
  const chartRange = useChartDateRange("1M")

  // Charts of an assessment: the same collections its PDF draws, without range filters
  const [assessmentId, setAssessmentId] = useState<string | null>(null)
  const assessmentFilters = useMemo(
    () => buildFilters([{ field: "clientId", operator: FilterOperator.eq, type: "uuid", value: clientId }]),
    [clientId],
  )
  const { assessments } = useAssessments({
    filters: assessmentFilters,
    pageSize: 50,
    orders: ["createAt__DESC", "id__DESC"],
  })
  const clientAssessments = useMemo(() => assessments.filter((a) => a.clientId === clientId), [assessments, clientId])

  useEffect(() => {
    let active = true

    void (async () => {
      setIsLoading(true)
      try {
        const servicePlan = await getClientServicePlanByClientId(clientId)
        if (!servicePlan) {
          if (active) {
            setGroups([])
            setHasServicePlan(false)
          }
          return
        }

        const categories = await getClientServicePlanCategories(servicePlan.id)
        const loaded = await Promise.all(
          categories.map(async (category) => ({
            category,
            items: await getClientServicePlanCategoryItems(category.id).catch(() => []),
          })),
        )

        if (active) {
          setGroups(loaded)
          setHasServicePlan(true)
          if (loaded.length > 0) setActiveCategoryId(loaded[0].category.id)
          onServicePlanResolvedRef.current?.(servicePlan.id)
        }
      } catch {
        if (active) {
          setGroups([])
          toast.error("Unable to load charts", {
            description: "Failed to load the client's service plan.",
          })
        }
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [clientId])

  const openDataCollection = useCallback(() => {
    const query = new URLSearchParams({ section: "data-collection" })
    if (clientServicePlanId) query.set("spId", clientServicePlanId)
    router.push(`/clients/${clientId}/configuration?${query.toString()}`)
  }, [clientId, clientServicePlanId, router])

  const totalItems = useMemo(
    () => groups.reduce((sum, group) => sum + group.items.length, 0),
    [groups],
  )

  const activeGroup = useMemo(
    () => groups.find((g) => g.category.id === activeCategoryId) ?? null,
    [groups, activeCategoryId],
  )

  const fetchStart =
    chartRange.chartDays.length > 0 ? format(chartRange.chartDays[0], "yyyy-MM-dd") : ""
  const fetchEnd =
    chartRange.chartDays.length > 0
      ? format(chartRange.chartDays[chartRange.chartDays.length - 1], "yyyy-MM-dd")
      : ""

  if (isLoading || isLoadingCatalog) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-[#037ECC]" />
      </div>
    )
  }

  if (!hasServicePlan) {
    return (
      <EmptyChartsCard message="This client has no active service plan yet." />
    )
  }

  if (totalItems === 0) {
    return <EmptyChartsCard message="No items configured in the client's service plan." />
  }

  return (
    <div className="space-y-6">
      {/* Sticky control bar: toolbar + category tabs */}
      <div className="sticky top-0 z-10 -mx-1 space-y-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
        {clientAssessments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <ClipboardList className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="text-xs font-medium text-slate-500">Show</span>
            <select
              value={assessmentId ?? ""}
              onChange={(e) => setAssessmentId(e.target.value || null)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none transition-colors hover:border-[#037ECC]/40 focus:border-[#037ECC] focus:ring-2 focus:ring-[#037ECC]/15"
            >
              <option value="">Selected date range</option>
              {clientAssessments.map((assessment) => (
                <option key={assessment.id} value={assessment.id}>
                  {assessmentLabel(assessment)}
                </option>
              ))}
            </select>
            {assessmentId && (
              <span className="text-xs text-slate-400">
                Same collections as this assessment&apos;s PDF (up to 170 per item)
              </span>
            )}
          </div>
        )}

        {!assessmentId && (
        <ChartDateRangeToolbar
          preset={chartRange.preset}
          rangeLabel={chartRange.rangeLabel}
          isAtToday={chartRange.isAtToday}
          interval={chartRange.interval}
          presetsDisabled={chartRange.presetsDisabled}
          onPresetChange={chartRange.setPreset}
          onIntervalChange={chartRange.setInterval}
          onPrev={chartRange.goToPrev}
          onNext={chartRange.goToNext}
          onToday={chartRange.goToToday}
          rangeStart={chartRange.rangeStart}
          rangeEnd={chartRange.rangeEnd}
          maxDate={chartRange.maxDate}
          onDateSelect={chartRange.goToDate}
          customStart={chartRange.customStart}
          customEnd={chartRange.customEnd}
          onCustomRangeChange={chartRange.setCustomRange}
        />
        )}

        {/* Category tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
          <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          {groups.map(({ category, items }) => {
            const isActive = category.id === activeCategoryId
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setActiveCategoryId(category.id)}
                className={cn(
                  "group relative flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all duration-200",
                  isActive
                    ? "bg-gradient-to-br from-[#037ECC] to-[#079CFB] text-white shadow-md shadow-[#037ECC]/20"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-[#037ECC]/30 hover:text-[#037ECC] hover:shadow-sm",
                )}
              >
                <span className="truncate max-w-[180px]">{category.categoryName}</span>
                <span
                  className={cn(
                    "inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums transition-colors",
                    isActive
                      ? "bg-white/25 text-white"
                      : "bg-slate-100 text-slate-500 group-hover:bg-[#037ECC]/10 group-hover:text-[#037ECC]",
                  )}
                >
                  {items.length}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Active category content */}
      {activeGroup && (
        <CategoryChartsSection
          key={`${activeGroup.category.id}:${assessmentId ?? "range"}`}
          assessmentId={assessmentId}
          clientId={clientId}
          category={activeGroup.category}
          items={activeGroup.items}
          typeEventMap={typeEventMap}
          chartDays={chartRange.chartDays}
          interval={chartRange.interval}
          fetchStart={fetchStart}
          fetchEnd={fetchEnd}
          onOpen={openDataCollection}
        />
      )}
    </div>
  )
}

interface CategoryChartsSectionProps {
  clientId: string
  /** Assessment whose PDF collections are shown instead of the date range */
  assessmentId: string | null
  category: ClientServicePlanCategorySummary
  items: ClientServicePlanCategoryMappedItem[]
  typeEventMap: Map<string, { name: string }>
  chartDays: Date[]
  interval: ChartInterval
  fetchStart: string
  fetchEnd: string
  onOpen: () => void
}

/**
 * Una categoría = un GET de valores. Las tarjetas reciben el slice de su item
 * y no vuelven a pegarle al endpoint por item.
 */
function CategoryChartsSection({
  clientId,
  assessmentId,
  category,
  items,
  typeEventMap,
  chartDays,
  interval,
  fetchStart,
  fetchEnd,
  onOpen,
}: CategoryChartsSectionProps) {
  const { recordsByItemId, isLoading } = useClientDataCollectionValuesByCategory(
    category.id,
    fetchStart,
    fetchEnd,
    assessmentId,
  )
  // Assessment view: each item spans its own collections, drawn day by day like the PDF
  const assessmentDaysByItem = useMemo(() => {
    if (!assessmentId) return null
    return new Map(items.map((item) => [item.id, assessmentChartDays(recordsByItemId.get(item.id) ?? NO_RECORDS)]))
  }, [assessmentId, items, recordsByItemId])
  const assessmentSpan = useMemo(() => {
    const keys = [...recordsByItemId.values()].flat().map((r) => r.date.slice(0, 10)).sort()
    return keys.length > 0 ? { from: keys[0], to: keys[keys.length - 1] } : null
  }, [recordsByItemId])
  const categoryConfig = useCategoryLevelConfig(category.id)
  const typeNameOf = (item: ClientServicePlanCategoryMappedItem) =>
    typeEventMap.get(item.dataCollection?.typeEventCatalogId || category.typeEventCatalogId || "")?.name ??
    category.typeEventCatalogName ??
    ""
  // One request for the whole category, and only when some item is a Rate
  const hasRate = items.some((item) => resolveChartMetricKind(typeNameOf(item)) === "rate")
  const appointments = useClientAppointments({
    clientId: hasRate ? clientId : "",
    dateFrom: assessmentId ? (assessmentSpan?.from ?? "") : fetchStart,
    dateTo: assessmentId ? (assessmentSpan?.to ?? "") : fetchEnd,
  })

  return (
    <section>
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#037ECC]/10 to-[#079CFB]/10">
          <LineChart className="h-4 w-4 text-[#037ECC]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-800">
            {category.categoryName}
          </h2>
          <p className="text-xs text-slate-400">
            {items.length} {items.length === 1 ? "item" : "items"}
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyChartsCard message={`No items in ${category.categoryName}.`} />
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((item) => (
            <ReadOnlyItemChart
              key={item.id}
              item={item}
              collectionMethodName={typeNameOf(item)}
              categoryTypeId={category.typeEventCatalogId}
              categoryConfig={categoryConfig.config}
              chartDays={assessmentDaysByItem?.get(item.id) ?? chartDays}
              interval={assessmentId ? ChartInterval.DAILY : interval}
              records={recordsByItemId.get(item.id) ?? NO_RECORDS}
              appointments={appointments.appointments}
              isLoading={isLoading || categoryConfig.isLoading || appointments.isLoading}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}
    </section>
  )
}
