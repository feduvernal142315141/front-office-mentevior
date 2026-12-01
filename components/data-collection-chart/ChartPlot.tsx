"use client"

import { useEffect, useMemo, useRef } from "react"
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { resolveYScale, type ChartAppearance } from "@/lib/modules/data-collection-chart/appearance"
import { roundChartValue } from "@/lib/modules/data-collection-chart/metric"
import { linearRegression } from "@/lib/modules/data-collection-chart/trend"
import type { ChartColumn, ChartMetric, ChartModel } from "@/lib/modules/data-collection-chart/types"
import type { EnvironmentalChangesDisplay } from "@/lib/types/data-collection.types"
import { ChartPointShape } from "./ChartPointShape"
import { ChartTooltip } from "./ChartTooltip"
import { FixedYAxis } from "./FixedYAxis"
import {
  renderAxisBreak,
  renderEnvChangeMarkers,
  renderPhaseMarkers,
  renderTargetLine,
  pillHeadroom,
  targetLabelWidth,
} from "./markers"
import { useIsPrintingChart } from "./print-layout"

/** Empty columns left visible after the newest datapoint when a scrolling chart opens */
const COLUMNS_AFTER_LATEST = 3
/** Only a PDF squeezes this many columns into a fixed width; markers shrink so they don't merge */
const DENSE_PRINT_COLUMNS = 60
const MAX_COLUMNS_WITH_VALUES = 31

interface ChartPlotProps {
  model: ChartModel
  metric: ChartMetric
  appearance: ChartAppearance
  environmentalChanges: EnvironmentalChangesDisplay
  compact: boolean
}

export function ChartPlot({ model, metric, appearance, environmentalChanges, compact }: ChartPlotProps) {
  const { columns, isAggregated } = model
  const { series, baseline, xAxis, yAxis, target } = appearance
  const count = columns.length

  const xDomain = useMemo<[number, number]>(() => {
    if (count === 0) return [0, 1]
    const first = columns[0].x
    const last = columns[count - 1].x
    // A single column would collapse the numeric domain — give it room so the dot still lands
    return first === last ? [first - 1, last + 1] : [first, last]
  }, [columns, count])

  const scale = useMemo(() => {
    const values = columns.flatMap((c) => [c.value, c.baselineValue].filter((v): v is number => v != null))
    if (model.target && target.showLine) values.push(model.target.value)
    return resolveYScale({
      values,
      fixedDomain: metric.fixedDomain,
      suggestedMin: yAxis.suggestedMin,
      suggestedMax: yAxis.suggestedMax,
      fallbackMax: metric.kind === "rate" ? 5 : 20,
    })
  }, [columns, model.target, target.showLine, metric, yAxis.suggestedMin, yAxis.suggestedMax])

  const formatTick = (v: number) => (metric.valueSuffix === "%" ? `${v}%` : String(v))
  const yAxisWidth = Math.max(36, ...scale.ticks.map((t) => formatTick(t).length * 7 + 14))

  // Straight fit over the collected points, drawn only when the dataset has a trendline color
  const trendSegment = useMemo(() => {
    if (!series.trendlineColor) return null
    const points = columns.flatMap((c) => (c.value == null ? [] : [{ x: c.x, y: c.value }]))
    const fit = linearRegression(points)
    if (!fit) return null
    const at = (x: number) => ({ x, y: fit.intercept + fit.slope * x })
    return [at(points[0].x), at(points[points.length - 1].x)] as const
  }, [columns, series.trendlineColor])

  const hasBaseline = columns.some((c) => c.baselineValue != null)
  const isPrinting = useIsPrintingChart()
  const needsScroll = !isPrinting && count > (compact ? (isAggregated ? 10 : 20) : isAggregated ? 30 : 60)
  // Aggregated labels are horizontal, so each one needs room for its text ("BL Wk 10/11/2026 *")
  const longestLabel = Math.max(0, ...columns.map((c) => c.label.length + (c.partial ? 2 : 0)))
  const labelSlot = Math.max(60, longestLabel * 6 + 12)
  const columnWidth = isAggregated ? labelSlot : 30
  const width = needsScroll ? count * columnWidth : undefined
  const tickSize = count > 90 ? 8 : count > 30 ? 9 : 10

  // One tick per column. When the chart scrolls every column owns a fixed slot; when it is
  // squeezed into the available width keep one every Nth instead of stacking labels.
  const xTicks = useMemo(() => {
    const maxAggregated = compact
      ? Math.min(8, Math.floor(480 / labelSlot))
      : Math.min(14, Math.floor(1080 / labelSlot))
    const maxLabels = isAggregated ? maxAggregated : compact ? 16 : 24
    const step = needsScroll ? 1 : Math.max(1, Math.ceil(count / maxLabels))
    return columns.filter((_, index) => index % step === 0).map((c) => c.x)
  }, [columns, count, compact, isAggregated, needsScroll, labelSlot])

  // A long range opens where the latest data is, not at its oldest day
  const scrollRef = useRef<HTMLDivElement>(null)
  const latestIndex = columns.reduce((last, c, index) => (c.value != null ? index : last), -1)
  const rangeSignature = `${columns[0]?.key}|${columns[count - 1]?.key}|${latestIndex}`
  useEffect(() => {
    const element = scrollRef.current
    if (!needsScroll || !element) return
    const frame = requestAnimationFrame(() => {
      const target =
        latestIndex < 0
          ? element.scrollWidth
          : (latestIndex + 1 + COLUMNS_AFTER_LATEST) * columnWidth - element.clientWidth
      element.scrollLeft = Math.max(0, target)
    })
    return () => cancelAnimationFrame(frame)
  }, [needsScroll, rangeSignature, latestIndex, columnWidth])

  const valueLabel =
    series.showValues && count <= MAX_COLUMNS_WITH_VALUES
      ? {
          position: "top" as const,
          fontSize: 10,
          fill: "#64748B",
          formatter: (v: unknown) => (typeof v === "number" ? String(roundChartValue(v)) : ""),
        }
      : false

  // Every datapoint keeps its marker whatever the range: long ones scroll instead of crowding
  const isDensePrint = isPrinting && count > DENSE_PRINT_COLUMNS
  const pointSize = isDensePrint ? 2 : 4

  const dot = (pointStyle: typeof series.pointStyle, color: string, marksPartial = false) =>
    function Dot({ cx, cy, index, value }: { cx?: number; cy?: number; index?: number; value?: unknown }) {
      if (cx == null || cy == null || value == null) return <g key={index} />
      if (marksPartial && index != null && columns[index]?.partial) {
        return (
          <circle key={index} cx={cx} cy={cy} r={pointSize + 1} fill="white" stroke="#94A3B8" strokeWidth={2} strokeDasharray="2.5 2" />
        )
      }
      return <ChartPointShape key={index} cx={cx} cy={cy} pointStyle={pointStyle} color={color} size={pointSize} />
    }

  const xTitleHeight = xAxis.title ? 16 : 0
  const hasChangeLabels = environmentalChanges.displayMode === "LABEL" && model.environmentalChanges.length > 0
  // Pill headroom is added to the height so it never shrinks the plot
  const height = (compact ? 200 : 260) + xTitleHeight + pillHeadroom(hasChangeLabels) - 14
  const xAxisHeight = (isAggregated ? 40 : compact ? 56 : 70) + xTitleHeight

  const targetLabel =
    model.target && target.showLine && target.showLabel
      ? {
          text: compact ? model.target.shortLabel : model.target.label,
          placement: yAxis.onRight ? ("inside" as const) : ("outside" as const),
        }
      : null
  const labelGutter = targetLabel?.placement === "outside" ? targetLabelWidth(targetLabel.text) : 0
  const margin = {
    top: pillHeadroom(hasChangeLabels) + (xAxis.onTop ? 4 : 0),
    right: (yAxis.onRight ? 0 : 10) + labelGutter,
    bottom: xAxis.onTop ? 14 : 5,
    left: yAxis.onRight ? 10 : 0,
  }

  const fixedAxis = needsScroll ? (
    <FixedYAxis
      ticks={scale.ticks}
      min={scale.min}
      max={scale.max}
      top={margin.top + (xAxis.onTop ? xAxisHeight : 0)}
      bottom={height - margin.bottom - (xAxis.onTop ? 0 : xAxisHeight)}
      width={yAxisWidth}
      height={height}
      onRight={yAxis.onRight}
      format={formatTick}
    />
  ) : null

  return (
    <div className="flex items-start">
      {!yAxis.onRight && fixedAxis}
      <div ref={scrollRef} className={needsScroll ? "custom-scrollbar min-w-0 flex-1 overflow-x-auto" : "min-w-0 flex-1"}>
      <ResponsiveContainer width={width ?? "100%"} height={height}>
        <ComposedChart data={columns} margin={margin}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="hsl(240 20% 93%)"
            vertical={xAxis.showGrid}
            horizontal={yAxis.showGrid}
          />
          <XAxis
            type="number"
            dataKey="x"
            orientation={xAxis.onTop ? "top" : "bottom"}
            domain={xDomain}
            ticks={xTicks}
            tickFormatter={(x: number) => (columns[x] ? `${columns[x].label}${columns[x].partial ? " *" : ""}` : "")}
            tick={{ fontSize: tickSize, fill: "#64748B" }}
            axisLine={{ stroke: "#E2E8F0" }}
            tickLine={false}
            padding={isAggregated && labelSlot > 60 ? { left: 36, right: 36 } : { left: 24, right: 24 }}
            interval={0}
            angle={isAggregated ? 0 : -45}
            textAnchor={isAggregated ? "middle" : xAxis.onTop ? "start" : "end"}
            height={xAxisHeight}
            label={
              xAxis.title
                ? { value: xAxis.title, position: xAxis.onTop ? "insideTop" : "insideBottom", fontSize: 11, fill: "#94A3B8" }
                : undefined
            }
          />
          <YAxis
            hide={needsScroll}
            type="number"
            orientation={yAxis.onRight ? "right" : "left"}
            domain={[scale.min, scale.max]}
            ticks={scale.ticks}
            tickFormatter={formatTick}
            tick={{ fontSize: 11, fill: "#94A3B8" }}
            axisLine={{ stroke: "#E2E8F0" }}
            tickLine={false}
            width={yAxisWidth}
          />
          <Tooltip
            cursor={{ stroke: "#037ECC", strokeWidth: 1, strokeDasharray: "4 4" }}
            content={({ active, payload }) => {
              const column = payload?.[0]?.payload as ChartColumn | undefined
              return active && column ? (
                <ChartTooltip column={column} metric={metric} isAggregated={isAggregated} />
              ) : null
            }}
          />

          {/* Keeps the tooltip and axis alive when a series is empty */}
          <ReferenceLine y={scale.min} stroke="transparent" />

          {renderEnvChangeMarkers(model, environmentalChanges)}
          {renderPhaseMarkers(model, hasChangeLabels)}
          {renderTargetLine(model, target, xDomain[0], targetLabel)}
          {renderAxisBreak(model)}
          {trendSegment && (
            <ReferenceLine segment={trendSegment} stroke={series.trendlineColor!} strokeWidth={1.5} />
          )}

          {hasBaseline && (
            <Line
              type="monotone"
              dataKey="baselineValue"
              stroke={baseline.color}
              strokeWidth={2}
              strokeDasharray="6 3"
              dot={dot(baseline.pointStyle, baseline.color)}
              activeDot={{ r: 6, fill: baseline.color, stroke: "white", strokeWidth: 2 }}
              connectNulls
              isAnimationActive={false}
            />
          )}

          {series.isBar ? (
            <Bar
              dataKey="value"
              fill={series.fill}
              radius={[4, 4, 0, 0]}
              // A numeric axis has no band to derive the width from — pin it explicitly
              barSize={count > 30 ? 8 : count > 12 ? 14 : 24}
              label={valueLabel}
              isAnimationActive={false}
            />
          ) : (
            <Line
              type="monotone"
              dataKey="value"
              stroke={series.color}
              strokeWidth={isDensePrint ? 1.5 : 2.5}
              dot={dot(series.pointStyle, series.color, true)}
              activeDot={{ r: 5, fill: series.color, stroke: "white", strokeWidth: 2 }}
              connectNulls={series.connectGaps}
              label={valueLabel}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
      </div>
      {yAxis.onRight && fixedAxis}
    </div>
  )
}
