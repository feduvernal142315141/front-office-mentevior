/**
 * Overlays inside the plot area. These return arrays of Recharts elements instead of being
 * components because Recharts only recognises its own direct children.
 */
import { ReferenceArea, ReferenceLine } from "recharts"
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
