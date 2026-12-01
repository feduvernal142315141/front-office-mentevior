import { format } from "date-fns"
import { isTreatmentDay, treatmentStartKey } from "@/lib/modules/data-collection-chart/treatment"
import type { AppointmentNoteCategory } from "@/lib/types/appointment-note.types"

/** "YYYY-MM-DD" of the session, or null when the date can't be read */
export function toSessionDateKey(appointmentDate: string | null | undefined): string | null {
  if (!appointmentDate) return null
  if (/^\d{4}-\d{2}-\d{2}/.test(appointmentDate)) return appointmentDate.slice(0, 10)
  const date = new Date(appointmentDate)
  return isNaN(date.getTime()) ? null : format(date, "yyyy-MM-dd")
}

/**
 * Items whose treatment hasn't started on the session date (no Start date in their first
 * objective, or a later one). Their value and environmental change can't be collected, so
 * they are locked and not required. Without a session date nothing is locked.
 */
export function itemsBeforeTreatment(
  categories: AppointmentNoteCategory[],
  sessionDate: string | null | undefined,
): Set<string> {
  const sessionKey = toSessionDateKey(sessionDate)
  const locked = new Set<string>()
  if (!sessionKey) return locked
  for (const category of categories) {
    for (const item of category.items) {
      if (!isTreatmentDay(sessionKey, treatmentStartKey(item.objetive))) locked.add(item.id)
    }
  }
  return locked
}
