/**
 * The Y axis of a scrolling chart, drawn beside the scroll area so the values stay readable
 * wherever the viewer is. `top` and `bottom` are the plot edges inside the chart's height.
 */
export function FixedYAxis({
  ticks,
  min,
  max,
  top,
  bottom,
  width,
  height,
  onRight,
  format,
}: {
  ticks: number[]
  min: number
  max: number
  top: number
  bottom: number
  width: number
  height: number
  onRight: boolean
  format: (value: number) => string
}) {
  const lineX = onRight ? 0.5 : width - 0.5
  const yOf = (value: number) => bottom - ((value - min) / (max - min)) * (bottom - top)

  return (
    <svg width={width} height={height} className="shrink-0" aria-hidden="true">
      <line x1={lineX} x2={lineX} y1={top} y2={bottom} stroke="#E2E8F0" />
      {ticks.map((tick) => (
        <text
          key={tick}
          x={onRight ? 8 : width - 8}
          y={yOf(tick)}
          dy="0.35em"
          textAnchor={onRight ? "start" : "end"}
          fontSize={11}
          fill="#94A3B8"
        >
          {format(tick)}
        </text>
      ))}
    </svg>
  )
}
