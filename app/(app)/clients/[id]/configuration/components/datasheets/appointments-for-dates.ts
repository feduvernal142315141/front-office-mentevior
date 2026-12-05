import { getAppointmentsByClient } from "@/lib/modules/schedules/services/appointments.service"
import type { Appointment } from "@/lib/types/appointment.types"
import { format } from "date-fns"
import { parseLocalDate } from "./datasheet-utils"

/**
 * Appointment a date is saved with. When the grid was opened from an appointment, that appointment
 * only owns its own date; every other edited date keeps the appointment of that day. Before, the
 * opened appointment was sent for every date, so edits on other days were linked to the wrong session.
 */
export function appointmentIdForDate(
  dateKey: string,
  appointmentsByDate: Map<string, Appointment>,
  opened?: { id?: string | null; date?: string | null },
  savedByDate?: Map<string, string>,
): string | null {
  if (opened?.id && opened.date?.slice(0, 10) === dateKey) return opened.id
  // Backend finds the record to update by (item, appointment) only, and overwrites its date
  // (answer 2026-12-04, 1.8). A day that already has a record is saved over that same record;
  // sending another appointment could move that appointment's record from its own date onto this one.
  const saved = savedByDate?.get(dateKey)
  if (saved) return saved
  return appointmentsByDate.get(dateKey)?.id ?? null
}

/**
 * Splits the dates about to be saved into the ones linked to a session and the ones without any.
 * Backend can't save a record without an appointment ("Appointment not found"), so those days are
 * not sent: the grid keeps them as pending and the user is told why.
 */
export function resolveSaveAppointments(
  dateKeys: string[],
  resolve: (dateKey: string) => string | null,
): { linked: { dateKey: string; appointmentId: string }[]; withoutAppointment: string[] } {
  const linked: { dateKey: string; appointmentId: string }[] = []
  const withoutAppointment: string[] = []
  for (const dateKey of dateKeys) {
    const appointmentId = resolve(dateKey)
    if (appointmentId) linked.push({ dateKey, appointmentId })
    else withoutAppointment.push(dateKey)
  }
  return { linked, withoutAppointment }
}

export function missingAppointmentMessage(dateKeys: string[]): string {
  const days = [...dateKeys].sort().map((key) => format(parseLocalDate(key), "MMM d")).join(", ")
  const plural = dateKeys.length > 1
  return `${days} ${plural ? "have" : "has"} no appointment, so ${plural ? "those days were" : "that day was"} not saved. Create the appointment first.`
}

/** Backend's own message when it gives one (e.g. a 422), so the user knows why nothing was saved */
export function saveErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/**
 * Appointment of the record each date shows. When a date has more than one record, the grid and
 * the chart show the last one, so that is the one an edit updates.
 */
export function savedAppointmentsByDate(
  records: { date: string; appointmentId?: string | null }[],
): Map<string, string> {
  const map = new Map<string, string>()
  for (const record of records) {
    if (record.appointmentId) map.set(record.date.slice(0, 10), record.appointmentId)
  }
  return map
}

/** The record a day shows: with more than one, the grid and the chart show the last one */
export function savedRecordForDate<T extends { id: string; date: string }>(records: T[], dateKey: string): T | null {
  let found: T | null = null
  for (const record of records) {
    if (record.date.slice(0, 10) === dateKey) found = record
  }
  return found
}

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
