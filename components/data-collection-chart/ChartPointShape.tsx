import { PointStyle } from "@/lib/modules/service-plans/constants/chart.constants"

/** The point marker chosen in the dataset settings of the chart */
export function ChartPointShape({
  cx,
  cy,
  pointStyle,
  color,
  size = 4,
}: {
  cx: number
  cy: number
  pointStyle: PointStyle
  color: string
  size?: number
}) {
  const hollow = { fill: "white", stroke: color, strokeWidth: 2 }
  const stroke = { stroke: color, strokeWidth: 2, strokeLinecap: "round" as const, fill: "none" }
  const s = size

  switch (pointStyle) {
    case PointStyle.RECT:
    case PointStyle.RECT_ROUNDED:
      return (
        <rect x={cx - s} y={cy - s} width={s * 2} height={s * 2} rx={pointStyle === PointStyle.RECT_ROUNDED ? s / 2 : 0} {...hollow} />
      )
    case PointStyle.RECT_ROT:
      return <path d={`M${cx} ${cy - s - 1}L${cx + s + 1} ${cy}L${cx} ${cy + s + 1}L${cx - s - 1} ${cy}Z`} {...hollow} />
    case PointStyle.TRIANGLE:
      return <path d={`M${cx} ${cy - s - 1}L${cx + s + 1} ${cy + s}L${cx - s - 1} ${cy + s}Z`} {...hollow} />
    case PointStyle.STAR:
      return (
        <path
          d={`M${cx - s} ${cy}H${cx + s}M${cx} ${cy - s}V${cy + s}M${cx - s + 1} ${cy - s + 1}L${cx + s - 1} ${cy + s - 1}M${cx + s - 1} ${cy - s + 1}L${cx - s + 1} ${cy + s - 1}`}
          {...stroke}
        />
      )
    case PointStyle.CROSS:
      return <path d={`M${cx - s} ${cy}H${cx + s}M${cx} ${cy - s}V${cy + s}`} {...stroke} />
    case PointStyle.CROSS_ROT:
      return <path d={`M${cx - s} ${cy - s}L${cx + s} ${cy + s}M${cx + s} ${cy - s}L${cx - s} ${cy + s}`} {...stroke} />
    case PointStyle.DASH:
    case PointStyle.LINE:
      return <path d={`M${cx - s - 1} ${cy}H${cx + s + 1}`} {...stroke} />
    default:
      return <circle cx={cx} cy={cy} r={s} {...hollow} />
  }
}
