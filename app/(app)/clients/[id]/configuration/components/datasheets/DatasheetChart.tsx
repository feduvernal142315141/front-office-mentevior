"use client"

import { Loader2 } from "lucide-react"
import { DataCollectionChart } from "@/components/data-collection-chart/DataCollectionChart"
import { toChartDataSettings } from "@/lib/modules/data-collection-chart/effective-config"
import { useDataCollectionChart } from "@/lib/modules/data-collection-chart/use-data-collection-chart"
import { useItemLevelConfig } from "@/lib/modules/data-collection-chart/use-level-config"
import type { ChartLiveEntry, ChartRecord } from "@/lib/modules/data-collection-chart/types"
import type { ClientServicePlanCategoryMappedItem } from "@/lib/types/client-service-plan.types"
import type { DataCollectionConfig } from "@/lib/types/data-collection.types"
import { ActiveObjectiveBanner } from "./ActiveObjectiveBanner"
import { ChartDateRangeToolbar } from "./ChartDateRangeToolbar"
import { ExportableChart } from "./ExportableChart"
import { useChartDateRange } from "./useChartDateRange"

interface DatasheetChartProps {
  clientId: string
  activeItem: ClientServicePlanCategoryMappedItem
  typeName: string
  /** Settings the datasheet captures data with */
  dcConfig: DataCollectionConfig | null
  /** Saved records loaded by the grid */
  savedRecords: ChartRecord[]
  /** What the grid currently shows, including unsaved edits */
  live: Record<string, ChartLiveEntry>
  baselineEdits: Map<string, number>
}

/** Range toolbar, objective banner and exportable chart shown under every datasheet */
export function DatasheetChart({
  clientId,
  activeItem,
  typeName,
  dcConfig,
  savedRecords,
  live,
  baselineEdits,
}: DatasheetChartProps) {
  const range = useChartDateRange("1W")
  // The item's own chart settings win over the category's, even when both share the type
  const { config: itemConfig } = useItemLevelConfig(activeItem.id)

  const chart = useDataCollectionChart({
    itemId: activeItem.id,
    clientId,
    typeName,
    settings: toChartDataSettings(dcConfig),
    chartConfig: itemConfig?.chart ?? dcConfig?.chart,
    baselines: activeItem.baseline,
    objectives: activeItem.objetive,
    chartDays: range.chartDays,
    interval: range.interval,
    freshRecords: savedRecords,
    live,
    baselineEdits,
  })

  return (
    <div className="space-y-2">
      <ChartDateRangeToolbar
        preset={range.preset}
        rangeLabel={range.rangeLabel}
        isAtToday={range.isAtToday}
        interval={range.interval}
        presetsDisabled={range.presetsDisabled}
        onPresetChange={range.setPreset}
        onIntervalChange={range.setInterval}
        onPrev={range.goToPrev}
        onNext={range.goToNext}
        onToday={range.goToToday}
        rangeStart={range.rangeStart}
        rangeEnd={range.rangeEnd}
        maxDate={range.maxDate}
        onDateSelect={range.goToDate}
        customStart={range.customStart}
        customEnd={range.customEnd}
        onCustomRangeChange={range.setCustomRange}
      />
      <ActiveObjectiveBanner objectives={activeItem.objetive} />
      {chart.isLoading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-24 shadow-sm">
          <Loader2 className="h-5 w-5 animate-spin text-[#037ECC]" />
        </div>
      ) : (
        <ExportableChart
          itemName={activeItem.itemName}
          rangeLabel={range.rangeLabel}
          fileName={`${activeItem.itemName} - ${typeName || "Chart"}.pdf`}
        >
          <DataCollectionChart
            model={chart.model}
            metric={chart.metric}
            appearance={chart.appearance}
            interval={range.interval}
            environmentalChanges={activeItem.environmentalChanges}
          />
        </ExportableChart>
      )}
    </div>
  )
}
