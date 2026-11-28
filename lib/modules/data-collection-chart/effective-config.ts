import type { DataCollectionConfig, ItemDataCollectionConfig } from "@/lib/types/data-collection.types"

/** The data collection settings a chart needs, whatever payload they came from */
export interface ChartDataSettings {
  type?: string | null
  weeklyValue?: string | null
  unitOfTime?: string | null
  numberOfIntervals?: number | null
}

export function toChartDataSettings(
  config: DataCollectionConfig | ItemDataCollectionConfig | null | undefined,
): ChartDataSettings | null {
  if (!config) return null
  return {
    type: config.type,
    weeklyValue: config.weeklyDailyValue,
    unitOfTime: config.unitOfTime,
    numberOfIntervals: config.suggestedNumberOfRecordings,
  }
}

/**
 * Same rule as the datasheets: an item only overrides its category when it collects a
 * different type; otherwise the category settings are the ones data is captured with.
 */
export function resolveEffectiveSettings(
  item: ChartDataSettings | null | undefined,
  category: ChartDataSettings | null | undefined,
): ChartDataSettings {
  const itemOverrides = !!item?.type && item.type !== category?.type
  const [primary, fallback] = itemOverrides ? [item, null] : [category, item]
  return {
    type: primary?.type || fallback?.type,
    weeklyValue: primary?.weeklyValue ?? fallback?.weeklyValue,
    unitOfTime: primary?.unitOfTime ?? fallback?.unitOfTime,
    numberOfIntervals: primary?.numberOfIntervals ?? fallback?.numberOfIntervals,
  }
}
