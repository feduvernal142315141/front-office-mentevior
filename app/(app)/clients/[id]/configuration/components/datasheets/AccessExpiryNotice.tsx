"use client"

import { Info } from "lucide-react"
import { formatAccessDateTime, soonestActiveAccessUntil } from "@/lib/modules/data-collection-access/access-window"
import { useCompanyTimeZone } from "@/lib/modules/data-collection-access/hooks/use-company-time-zone"

interface AccessExpiryNoticeProps {
  appointments: { blocked?: boolean; dataCollectionAccessUntil?: string | null }[]
}

/** When blocked sessions on screen are open through a Data Collection Access: until when */
export function AccessExpiryNotice({ appointments }: AccessExpiryNoticeProps) {
  const until = soonestActiveAccessUntil(appointments)
  return until ? <AccessExpiryMessage until={until} /> : null
}

/** Separate so the company zone is only requested when there is a time to show */
function AccessExpiryMessage({ until }: { until: string }) {
  const timeZone = useCompanyTimeZone()
  return (
    <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3">
      <Info className="h-4 w-4 shrink-0 text-[#037ECC]" />
      <p className="text-sm text-slate-700">
        Data collection unlocked for closed sessions until <span className="font-semibold">{formatAccessDateTime(until, timeZone)}</span>.
      </p>
    </div>
  )
}
