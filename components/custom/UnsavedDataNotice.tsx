"use client"

import { AlertTriangle, RotateCcw } from "lucide-react"

/** Warning shown after a failed save while some entries are still only on screen */
export function UnsavedDataNotice({
  message,
  retryType = "button",
  onRetry,
  retryDisabled,
}: {
  message: string
  /** "submit" retries through the surrounding form */
  retryType?: "button" | "submit"
  onRetry?: () => void
  retryDisabled?: boolean
}) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
      <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
      <p className="flex-1 text-sm text-red-800">{message}</p>
      <button
        type={retryType}
        onClick={onRetry}
        disabled={retryDisabled}
        className="flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Retry save
      </button>
    </div>
  )
}
