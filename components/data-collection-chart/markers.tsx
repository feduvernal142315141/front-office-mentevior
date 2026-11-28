/**
 * Overlays inside the plot area. These return arrays of Recharts elements instead of being
 * components because Recharts only recognises its own direct children.
 */
import { ReferenceArea, ReferenceLine } from "recharts"
import type { ChartAppearance } from "@/lib/modules/data-collection-chart/appearance"
import type { ChartModel } from "@/lib/modules/data-collection-chart/types"
import type { EnvironmentalChangesDisplay } from "@/lib/types/data-collection.types"

const ENV_CHANGE_COLOR = "#14B8A6"
export const PHASE_COLOR = "#475569"

interface ViewBox {
  x?: number
  y?: number
  width?: number
  height?: number
}

const PILL_ROW = 22

/** Space to reserve above the plot for the pills */
export function pillHeadroom(hasChangeLabels: boolean): number {
  return hasChangeLabels ? 52 : 30
}

/** Pills sit above the plot area; `row` 0 is the one closest to it */
function pill(text: string, color: string, row = 0) {
  return function PillLabel({ viewBox }: { viewBox?: ViewBox }) {
    const x = viewBox?.x ?? 0
    const y = (viewBox?.y ?? 0) - 8 - row * PILL_ROW
    const width = Math.max(26, text.length * 6.5 + 14)
    return (
      <g>
        <rect x={x - width / 2} y={y - 14} width={width} height={19} rx={9.5} fill={color} />
        <text x={x} y={y - 1} textAnchor="middle" fill="#fff" fontSize={10} fontWeight={600} letterSpacing={0.4}>
          {text}
        </text>
      </g>
    )
  }
}

export function renderEnvChangeMarkers(model: ChartModel, display: EnvironmentalChangesDisplay) {
  if (display.displayMode === "LIST_ONLY") return null

  // Several changes can share a column (aggregated views): one line, one combined tag
  const byColumn = new Map<number, string[]>()
  for (const change of model.environmentalChanges) {
    byColumn.set(change.x, [...(byColumn.get(change.x) ?? []), change.tag])
  }

  return [...byColumn].map(([x, tags]) => (
    <ReferenceLine
      key={`env-${x}`}
      x={x}
      stroke={ENV_CHANGE_COLOR}
      strokeWidth={1.5}
      strokeDasharray="2 4"
      label={
        display.displayMode === "LABEL"
          ? pill(tags.length > 1 ? `${tags[0]} +${tags.length - 1}` : tags[0], ENV_CHANGE_COLOR)
          : undefined
      }
    />
  ))
}

export function renderPhaseMarkers(model: ChartModel, hasChangeLabels: boolean) {
  return [
    model.treatmentLineX !== null && (
      <ReferenceLine
        key="treatment"
        x={model.treatmentLineX}
        stroke="#0F172A"
        strokeWidth={2}
        label={pill("Treatment", "#0F172A", hasChangeLabels ? 1 : 0)}
      />
    ),
    ...model.phaseLineXs.map((x) => (
      <ReferenceLine key={`phase-${x}`} x={x} stroke={PHASE_COLOR} strokeWidth={1.5} strokeDasharray="8 4" />
    )),
    ...model.stoRanges.map((sto) => (
      <ReferenceArea
        key={`sto-${sto.number}`}
        x1={sto.fromX}
        x2={sto.toX}
        fill="transparent"
        strokeOpacity={0}
        label={({ viewBox }: { viewBox?: ViewBox }) => (
          <text
            x={(viewBox?.x ?? 0) + (viewBox?.width ?? 0) / 2}
            y={(viewBox?.y ?? 0) + (viewBox?.height ?? 0) - 10}
            textAnchor="middle"
            fill="#64748B"
            fontSize={11}
            fontWeight={600}
          >
            {`STO#${sto.number}`}
          </text>
        )}
      />
    )),
  ]
}

/** Marks a jump in time on the axis ("//") */
export function renderAxisBreak(model: ChartModel) {
  if (model.axisBreakX === null) return null
  return (
    <ReferenceLine
      key="axis-break"
      x={model.axisBreakX}
      stroke="transparent"
      label={({ viewBox }: { viewBox?: ViewBox }) => {
        const x = viewBox?.x ?? 0
        const y = (viewBox?.y ?? 0) + (viewBox?.height ?? 0)
        return (
          <g stroke="#94A3B8" strokeWidth={1.5}>
            <title>Dates are skipped here</title>
            <rect x={x - 5} y={y - 3} width={10} height={6} fill="white" stroke="none" />
            <path d={`M${x - 6} ${y + 5}L${x} ${y - 5}M${x} ${y + 5}L${x + 6} ${y - 5}`} />
          </g>
        )
      }}
    />
  )
}

/** Space the target label needs beside the plot so it never covers a datapoint */
export function targetLabelWidth(text: string): number {
  return text.length * 6 + 12
}

/** Horizontal line at the value the objective in progress asks for */
export function renderTargetLine(
  model: ChartModel,
  style: ChartAppearance["target"],
  xMin: number,
  /** `outside`: right of the plot · `inside`: above the end of the line (axis on the right) */
  label: { text: string; placement: "outside" | "inside" } | null,
) {
  const { target } = model
  if (!target || !style.showLine) return null
  // Starts half a column early so it has length even when the objective starts on the last one
  const fromX = Math.max(xMin, target.fromX - 0.5)

  return (
    <ReferenceLine
      segment={[
        { x: fromX, y: target.value },
        { x: target.toX, y: target.value },
      ]}
      stroke={style.color}
      strokeWidth={2}
      strokeDasharray={style.dashed ? "12 4 3 4" : undefined}
      label={
        label
          ? ({ viewBox }: { viewBox?: ViewBox }) => {
              const outside = label.placement === "outside"
              const width = targetLabelWidth(label.text)
              // The plot keeps a 24px padding after the last column
              const end = (viewBox?.x ?? 0) + (viewBox?.width ?? 0)
              const left = outside ? end + 28 : end - width
              const y = (viewBox?.y ?? 0) + (outside ? 3.5 : -6)
              return (
                <g>
                  {style.background && (
                    <rect x={left} y={y - 11} width={width} height={15} rx={4} fill={style.background} />
                  )}
                  <text x={left + 5} y={y} fill={style.fontColor} fontSize={10} fontWeight={600}>
                    {label.text}
                  </text>
                </g>
              )
            }
          : undefined
      }
    />
  )
}
