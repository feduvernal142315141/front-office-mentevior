import { BarChart3, Minus, Target, TrendingDown, TrendingUp } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ObjectiveEvaluation } from "@/lib/modules/data-collection-chart/evaluation"
import type { TrendInfo } from "@/lib/modules/data-collection-chart/trend"

/** Trend of the collected data and result of the objective in progress */
export function TrendFooter({
  trend,
  evaluation,
  objectiveLabel,
  compact = false,
}: {
  trend: TrendInfo | null
  evaluation: ObjectiveEvaluation | null
  objectiveLabel: string | null
  compact?: boolean
}) {
  if (!trend && !evaluation) return null

  return (
    <div
      className={cn(
        "mt-4 flex flex-wrap items-center rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-2.5",
        compact ? "gap-x-3 gap-y-1.5" : "gap-x-4 gap-y-2",
      )}
    >
      {trend && <TrendSummary trend={trend} />}
      {objectiveLabel && (
        <div className="flex items-center gap-1.5" title="Objective in progress">
          <Target className="h-3.5 w-3.5 text-slate-400" />
          <span className="text-xs font-semibold text-slate-500">{objectiveLabel}</span>
        </div>
      )}
      {evaluation && <EvaluationBadge evaluation={evaluation} />}
    </div>
  )
}

function TrendSummary({ trend }: { trend: TrendInfo }) {
  const Icon = trend.direction === "Increasing" ? TrendingUp : trend.direction === "Decreasing" ? TrendingDown : Minus
  const iconTone = trend.tone === "good" ? "text-emerald-500" : trend.tone === "bad" ? "text-rose-500" : "text-amber-500"
  const textTone = trend.tone === "good" ? "text-emerald-600" : trend.tone === "bad" ? "text-rose-600" : "text-amber-600"

  return (
    <>
      <div className="flex items-center gap-2">
        <BarChart3 className="h-3.5 w-3.5 text-slate-400" />
        <span className="text-xs font-semibold text-slate-600">
          Datapoints: <span className="tabular-nums text-slate-800">{trend.count}</span>
        </span>
      </div>
      <div
        className="flex cursor-help items-center gap-1.5"
        title={`Linear regression · slope: ${trend.slope.toFixed(2)} per day · intercept: ${trend.intercept.toFixed(2)}`}
      >
        <Icon className={cn("h-3.5 w-3.5", iconTone)} />
        <span className="text-xs font-semibold text-slate-600">
          Trend: <span className={textTone}>{trend.arrow} {trend.direction}</span>
        </span>
      </div>
    </>
  )
}

function EvaluationBadge({ evaluation }: { evaluation: ObjectiveEvaluation }) {
  const base = "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"

  if (evaluation.status === "pending") {
    return (
      <span
        className={cn(base, "border-slate-200 bg-white text-slate-500")}
        title={`The objective is judged on finished ${evaluation.period}s inside the selected range`}
      >
        No complete {evaluation.period} in view
      </span>
    )
  }

  return (
    <span
      className={cn(
        base,
        evaluation.met ? "border-emerald-200 bg-emerald-50 text-emerald-600" : "border-rose-200 bg-rose-50 text-rose-600",
      )}
      title={`Latest complete ${evaluation.period} in the selected range`}
    >
      {evaluation.met ? "Met" : "Not met"}
      <span className="font-semibold tabular-nums">
        ({evaluation.value} · {evaluation.periodLabel})
      </span>
    </span>
  )
}
