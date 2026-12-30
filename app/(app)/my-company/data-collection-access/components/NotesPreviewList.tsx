"use client"

import { format } from "date-fns"
import { AlertTriangle, FileText } from "lucide-react"
import { parseLocalDate } from "@/lib/date"
import type { StatusTone } from "@/lib/modules/batch-claims/claim-md-status"
import { ClaimMdStatusBadge } from "@/app/(app)/my-company/billing/billed-claims/components/ClaimMdStatusBadge"
import type { DataCollectionAccessPreviewNote } from "@/lib/types/data-collection-access.types"

const NOTE_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  read: { label: "Read Only", tone: "info" },
  active: { label: "Active", tone: "success" },
  close: { label: "Closed", tone: "warning" },
  lock: { label: "Locked", tone: "danger" },
}

function formatDay(value: string): string {
  try {
    return format(parseLocalDate(value), "EEE, MM/dd/yyyy")
  } catch {
    return value
  }
}

/** "09:00:00" → "9:00 AM" */
function formatTime(value: string): string {
  const [h, m] = value.split(":").map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return value
  const date = new Date(2000, 0, 1, h, m)
  return format(date, "h:mm a")
}

interface NotesPreviewListProps {
  canPreview: boolean
  isLoading: boolean
  error: string | null
  notes: DataCollectionAccessPreviewNote[]
  hasNoNotes: boolean
}

export function NotesPreviewList({ canPreview, isLoading, error, notes, hasNoNotes }: NotesPreviewListProps) {
  if (!canPreview) {
    return (
      <p className="text-sm text-slate-500">
        Select the provider, the client and the date range to see the notes that will be unlocked.
      </p>
    )
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-12 animate-pulse rounded-xl border border-slate-200 bg-slate-100" />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3">
        <p className="text-sm text-red-600">{error}</p>
      </div>
    )
  }

  if (hasNoNotes) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p className="text-sm text-amber-800">
          There are no notes for this provider and client between those dates. Choose another range.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-slate-700">
        {notes.length} note{notes.length !== 1 ? "s" : ""} will be unlocked. Notes created later in this range are not included.
      </p>
      <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
        {notes.map((note) => {
          const status = NOTE_STATUS[note.noteStatus.toLowerCase()]
          return (
            <div
              key={note.appointmentId}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5"
            >
              <FileText className="h-4 w-4 shrink-0 text-[#037ECC]" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{formatDay(note.date)}</span>
              <span className="text-sm text-slate-500">
                {formatTime(note.timeInit)} – {formatTime(note.timeEnd)}
              </span>
              {note.billingCode && <span className="text-sm font-semibold text-slate-700">{note.billingCode}</span>}
              {status && <ClaimMdStatusBadge badge={status} />}
            </div>
          )
        })}
      </div>
    </div>
  )
}
