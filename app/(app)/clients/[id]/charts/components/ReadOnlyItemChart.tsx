"use client"

import { LineChart, Loader2, LockKeyhole } from "lucide-react"

import { DataCollectionChart } from "@/components/data-collection-chart/DataCollectionChart"
import { parseClientChartConfig } from "@/lib/modules/client-service-plan/services/client-data-collection.service"
import { resolveEffectiveSettings, toChartDataSettings } from "@/lib/modules/data-collection-chart/effective-config"
import { resolveChartMetricKind } from "@/lib/modules/data-collection-chart/metric"
import { useDataCollectionChart } from "@/lib/modules/data-collection-chart/use-data-collection-chart"
import { typeIsFrequency } from "@/lib/modules/service-plans/constants/data-collection.constants"
import type { ChartInterval } from "@/lib/modules/service-plans/constants/chart.constants"
import type { Appointment } from "@/lib/types/appointment.types"
import type { ClientDataCollectionRecord } from "@/lib/types/client-data-collection.types"
import type { ClientServicePlanCategoryMappedItem } from "@/lib/types/client-service-plan.types"
import type { DataCollectionConfig } from "@/lib/types/data-collection.types"

import { ActiveObjectiveBanner } from "../../configuration/components/datasheets/ActiveObjectiveBanner"

/** Types without a datasheet have no collected data to draw */
function isChartableType(typeName: string): boolean {
  return resolveChartMetricKind(typeName) !== "count" || typeIsFrequency(typeName)
}

interface ReadOnlyItemChartProps {
  item: ClientServicePlanCategoryMappedItem
  /** Resolved name of the collection method (not the catalog id) */
  collectionMethodName: string
  categoryTypeId?: string
  categoryConfig: DataCollectionConfig | null
  chartDays: Date[]
  interval: ChartInterval
  /** Preloaded with one request per category (`…/by-category-id`) */
  records: ClientDataCollectionRecord[]
  /** Client appointments of the range; Rate divides by their duration */
  appointments: Appointment[]
  isLoading: boolean
  onOpen?: () => void
}

/** Read-only chart of one item: collected values of the range plus its baselines */
export function ReadOnlyItemChart({
  item,
  collectionMethodName,
  categoryTypeId,
  categoryConfig,
  chartDays,
  interval,
  records,
  appointments,
  isLoading,
  onOpen,
}: ReadOnlyItemChartProps) {
  const own = item.dataCollection
  const settings = resolveEffectiveSettings(
    own && {
      type: own.typeEventCatalogId,
      weeklyValue: own.weeklyValue,
      unitOfTime: own.unitOfTime,
      numberOfIntervals: own.recordingsNumber,
    },
    { ...toChartDataSettings(categoryConfig), type: categoryTypeId },
  )

  const chart = useDataCollectionChart({
    itemId: item.id,
    typeName: collectionMethodName,
    settings,
    chartConfig: parseClientChartConfig(item.chart) ?? categoryConfig?.chart,
    baselines: item.baseline,
    objectives: item.objetive,
    chartDays,
    interval,
    preloadedRecords: records,
    preloadedLoading: isLoading,
    preloadedAppointments: appointments,
  })

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        className="group flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50/70 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-800">{item.itemName}</p>
          <p className="mt-0.5 text-xs text-slate-400">{collectionMethodName || "No collection method"}</p>
        </div>
        {onOpen && (
          <span className="mt-0.5 shrink-0 rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-400 transition-colors group-hover:border-[#037ECC]/40 group-hover:text-[#037ECC]">
            Open
          </span>
        )}
      </button>

      <div className="border-t border-slate-100 px-4 py-3">
        {!isChartableType(collectionMethodName) ? (
          <UnsupportedChart collectionMethodName={collectionMethodName} />
        ) : chart.isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-5 w-5 animate-spin text-[#037ECC]" />
          </div>
        ) : (
          <div className="space-y-3">
            <ActiveObjectiveBanner objectives={item.objetive} />
            <DataCollectionChart
              model={chart.model}
              metric={chart.metric}
              appearance={chart.appearance}
              interval={interval}
              environmentalChanges={item.environmentalChanges}
            />
          </div>
        )}
      </div>
    </div>
  )
}

function UnsupportedChart({ collectionMethodName }: { collectionMethodName: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center">
      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-300 shadow-sm">
        <LockKeyhole className="h-4 w-4" />
      </div>
      <p className="text-sm font-medium text-slate-600">
        {collectionMethodName || "This method"} has no chart yet
      </p>
    </div>
  )
}

/** Card vacía, para categorías sin items configurados */
export function EmptyChartsCard({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-10">
      <LineChart className="h-6 w-6 text-slate-300" />
      <p className="text-sm text-slate-500">{message}</p>
    </div>
  )
}
