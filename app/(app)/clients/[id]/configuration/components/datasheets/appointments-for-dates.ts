import { getAppointmentsByClient } from "@/lib/modules/schedules/services/appointments.service"
import type { Appointment } from "@/lib/types/appointment.types"

/**
 * Appointments of every date about to be saved. The grid only loads the window on screen,
 * while unsaved edits may belong to another one: those must still be linked to their own
 * appointment, so the missing dates are requested before saving.
 */
export async function appointmentsForDates(
  clientId: string,
  dateKeys: string[],
  loaded: Map<string, Appointment>,
): Promise<Map<string, Appointment>> {
  const missing = dateKeys.filter((key) => !loaded.has(key)).sort()
  if (missing.length === 0) return loaded

  const fetched = await getAppointmentsByClient(clientId, missing[0], missing[missing.length - 1])
  const result = new Map(loaded)
  for (const appointment of fetched) {
    const date = appointment.date ?? appointment.startsAt?.slice(0, 10)
    if (date && !result.has(date)) result.set(date, appointment)
  }
  return result
}
