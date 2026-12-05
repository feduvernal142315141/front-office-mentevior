import {
  ChartLineType,
  DEFAULT_CHART_CONFIG,
  ObjectivesLineType,
  PointStyle,
  isBaselineDataset,
  isObjectivesDataset,
  isStackedDataset,
  AxisPositionX,
  AxisPositionY,
  type ChartConfig,
  type ChartDatasetVisualConfig,
} from "@/lib/modules/service-plans/constants/chart.constants"
import { resolveChartYAxisTitle } from "@/lib/modules/service-plans/constants/chart-y-axis-title"
import { durationUnitLabel, rateUnitLabel } from "./metric"
import { resolveTimeSamplingProcedure, timeSamplingAxisTitle } from "./time-sampling"
import type { ChartMetricKind } from "./types"

const DEFAULT_SERIES_COLOR = "#037ECC"
const DEFAULT_BASELINE_COLOR = "#DC2626"

export interface ChartAppearance {
  series: {
    color: string
    fill: string
    isBar: boolean
    pointStyle: PointStyle
    showValues: boolean
    connectGaps: boolean
    /** null = no trend line */
    trendlineColor: string | null
  }
  baseline: { color: string; pointStyle: PointStyle }
  xAxis: { title: string; onTop: boolean; showGrid: boolean }
  yAxis: { title: string; onRight: boolean; showGrid: boolean; suggestedMin?: number; suggestedMax?: number }
  target: {
    showLine: boolean
    showLabel: boolean
    color: string
    dashed: boolean
    fontColor: string
    background: string | null
  }
}

function isVisibleColor(color: string | undefined): color is string {
  const value = (color ?? "").trim().toLowerCase()
  return value !== "" && value !== "transparent" && !/^#[0-9a-f]{6}00$/.test(value)
}

function findDataset(
  config: ChartConfig,
  matches: (title: string) => boolean,
): ChartDatasetVisualConfig | undefined {
  return config.datasets
    .map((id) => config.datasetConfigs?.[id])
    .find((dataset): dataset is ChartDatasetVisualConfig => !!dataset && matches(dataset.title))
}

/**
 * Turns the chart settings of the service plan into what the renderer draws.
 *
 * Not applied here on purpose: `interval` (the viewer picks the view in the toolbar) and the
 * `Tags` / `Sessions (count)` datasets, which have no data behind them.
 */
export function resolveChartAppearance(
  config: ChartConfig | null | undefined,
  kind: ChartMetricKind,
  unitOfTime?: string | null,
  /** Data collection type: tells PIR/WIR ("% of intervals") from MTS ("% of sampled moments") */
  typeName?: string | null,
): ChartAppearance {
  const chart = config ?? DEFAULT_CHART_CONFIG
  const total =
    findDataset(chart, (title) => title.trim().toLowerCase() === "total") ??
    findDataset(chart, (title) => !isBaselineDataset(title) && !isObjectivesDataset(title) && !isStackedDataset(title))
  const baseline = findDataset(chart, isBaselineDataset)
  const objectives = chart.objectives ?? DEFAULT_CHART_CONFIG.objectives!
  const color = total?.borderColor || DEFAULT_SERIES_COLOR

  const titleKind =
    kind === "interval" || kind === "percentage" ? "percentage" : kind === "count" ? "frequency" : kind
  const procedure = kind === "interval" ? resolveTimeSamplingProcedure(typeName) : null
  const percentageTitle = procedure ? timeSamplingAxisTitle(procedure) : undefined
  const unitLabel =
    kind === "duration" ? durationUnitLabel(unitOfTime) : kind === "rate" ? rateUnitLabel(unitOfTime) : undefined

  return {
    series: {
      color,
      fill: total?.backgroundColor || color,
      isBar: total?.type === ChartLineType.BAR,
      pointStyle: total?.pointStyle ?? PointStyle.CIRCLE,
      showValues: total?.showValues ?? false,
      // Empty columns are days without a session, not a break in the data
      connectGaps: total?.spanGaps ?? true,
      trendlineColor: isVisibleColor(total?.trendlineColor) ? total.trendlineColor : null,
    },
    baseline: {
      color: baseline?.borderColor || DEFAULT_BASELINE_COLOR,
      pointStyle: baseline?.pointStyle ?? PointStyle.CIRCLE,
    },
    xAxis: {
      title: chart.xAxis?.title ?? "",
      onTop: chart.xAxis?.position === AxisPositionX.TOP,
      showGrid: !!config && chart.xAxis?.hideGrid === false,
    },
    yAxis: {
      title: resolveChartYAxisTitle(titleKind, chart.yAxis?.title, unitLabel, percentageTitle),
      onRight: chart.yAxis?.position === AxisPositionY.RIGHT,
      showGrid: chart.yAxis?.hideGrid !== true,
      suggestedMin: chart.yAxis?.suggestedMin,
      // The generic default (20) would flatten a rate chart
      suggestedMax: config ? chart.yAxis?.suggestedMax : undefined,
    },
    target: {
      showLine: objectives.showLine,
      showLabel: objectives.showLabel,
      color: objectives.borderColor,
      dashed: objectives.lineType !== ObjectivesLineType.SOLID,
      fontColor: objectives.fontColor,
      background:
        objectives.showBackground && isVisibleColor(objectives.backgroundColor) ? objectives.backgroundColor : null,
    },
  }
}

/** Y axis range with round steps. `values` are everything drawn against the axis. */
export function resolveYScale(params: {
  values: number[]
  fixedDomain: [number, number] | null
  suggestedMin?: number
  suggestedMax?: number
  fallbackMax: number
}): { min: number; max: number; ticks: number[] } {
  const { values, fixedDomain, suggestedMin, suggestedMax, fallbackMax } = params
  if (fixedDomain) {
    const [min, max] = fixedDomain
    return { min, max, ticks: Array.from({ length: 6 }, (_, i) => min + (i * (max - min)) / 5) }
  }

  const min = Math.max(0, Math.min(suggestedMin ?? 0, ...values))
  const dataMax = values.length > 0 ? Math.max(...values) : 0
  const top = Math.max(suggestedMax || (dataMax > 0 ? 0 : fallbackMax), dataMax, min + 1)
  const rawStep = (top - min) / 5
  const magnitude = 10 ** Math.floor(Math.log10(rawStep))
  const step = [1, 2, 5, 10].find((m) => m * magnitude >= rawStep)! * magnitude
  const round = (v: number) => Math.round(v * 1000) / 1000
  // One free step above the highest value keeps points and labels inside the plot
  const max = round(min + (Math.floor((top - min) / step + 1e-9) + 1) * step)
  const count = Math.round((max - min) / step)
  return { min, max, ticks: Array.from({ length: count + 1 }, (_, i) => round(min + i * step)) }
}
