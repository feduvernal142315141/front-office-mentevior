import { canChangeDataCollection, UNSAVED_WITHOUT_ACCESS_MESSAGE } from "@/lib/modules/data-collection-access/access-window"
import type { Appointment } from "@/lib/types/appointment.types"
import { appointmentIdForDate, savedAppointmentsByDate } from "./appointments-for-dates"

/**
 * The notice for days whose save failed (SCRUM-309). Retry is off only when every one of them
 * belongs to a blocked session whose access was revoked or ended. A day whose session is not
 * loaded stays retryable: backend decides.
 */
export function unsavedDaysNotice(params: {
  unsavedDays: ReadonlySet<string>
  isBaselineDate: (dateKey: string) => boolean
  appointments: readonly Appointment[]
  appointmentsByDate: Map<string, Appointment>
  records: { date: string; appointmentId?: string | null }[]
  opened?: { id?: string | null; date?: string | null }
  now?: Date
}): { message: string; accessLost: boolean } {
  const { unsavedDays, isBaselineDate, appointments, appointmentsByDate, records, opened, now } = params
  const savedByDate = savedAppointmentsByDate(records)
  const accessLost =
    unsavedDays.size > 0 &&
    [...unsavedDays].every((dateKey) => {
      if (isBaselineDate(dateKey)) return false
      // The same appointment a retry would send
      const id = appointmentIdForDate(dateKey, appointmentsByDate, opened, savedByDate)
      const appointment = appointments.find((apt) => apt.id === id) ?? appointmentsByDate.get(dateKey)
      return !!appointment && !canChangeDataCollection(appointment, now)
    })
  const count = `${unsavedDays.size} ${unsavedDays.size === 1 ? "day was" : "days were"} not saved.`
  return {
    message: `${count} ${accessLost ? UNSAVED_WITHOUT_ACCESS_MESSAGE : "Your entries are still here. Retry to save only what is pending."}`,
    accessLost,
  }
}
