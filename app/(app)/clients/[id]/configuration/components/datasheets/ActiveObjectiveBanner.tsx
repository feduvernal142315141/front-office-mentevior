"use client"

import { AlertTriangle, Target } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  needsReviewMessage,
  normalizeObjectiveStatus,
  objectiveStoLabel,
  objectivesNeedingReview,
  resolveActiveObjective,
} from "@/lib/modules/data-collection-chart/objectives"
import type { ClientServicePlanItemObjective } from "@/lib/types/client-service-plan.types"

interface ActiveObjectiveBannerProps {
  objectives?: ClientServicePlanItemObjective[] | null
}

const STATUS_STYLES = {
  in_progress: {
    badge: "bg-[#037ECC]/10 text-[#037ECC] border-[#037ECC]/20",
    label: "In Progress",
    border: "border-[#037ECC]/20",
    bg: "bg-[#037ECC]/[0.03]",
    icon: "text-[#037ECC]",
  },
  mastered: {
    badge: "bg-emerald-50 text-emerald-600 border-emerald-200",
    label: "Mastered",
    border: "border-emerald-200",
    bg: "bg-emerald-50/50",
    icon: "text-emerald-500",
  },
  not_started: {
    badge: "bg-slate-100 text-slate-500 border-slate-200",
    label: "Not Started",
    border: "border-slate-200",
    bg: "bg-slate-50/50",
    icon: "text-slate-400",
  },
} as const

export function ActiveObjectiveBanner({ objectives }: ActiveObjectiveBannerProps) {
  const activeObjective = resolveActiveObjective(objectives)
  const reviewMessage = needsReviewMessage(objectivesNeedingReview(objectives))

  if (!activeObjective) return null

  const status = normalizeObjectiveStatus(activeObjective.status) ?? "not_started"
  const style = STATUS_STYLES[status]
  const stoLabel = objectiveStoLabel(activeObjective)

  const banner = (
    <div className={cn("flex items-start gap-3 rounded-xl border p-3.5", style.border, style.bg)}>
      <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", style.badge)}>
        <Target className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          {stoLabel && (
            <span className="text-xs font-bold text-slate-800">{stoLabel}</span>
          )}
          <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold", style.badge)}>
            {style.label}
          </span>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
          {activeObjective.name.replace(/^STO#?\d+:\s*/i, "")}
        </p>
      </div>
    </div>
  )

  if (!reviewMessage) return banner

  return (
    <div className="space-y-2">
      {banner}
      <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p className="leading-relaxed">{reviewMessage}</p>
      </div>
    </div>
  )
}
