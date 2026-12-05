import type { Appointment } from "@/lib/types/appointment.types"
import type { ClientServicePlanItemBaseline } from "@/lib/types/client-service-plan.types"
import type { ClientDataCollectionRecord } from "@/lib/types/client-data-collection.types"
import { getDateKey, parseLocalDate } from "./datasheet-utils"

export interface ProviderInitials {
  initials: string
  /** Full name, shown on hover */
  name: string
}

/** "Frank Hernandez Duvernal" → "FHD"; at most three letters, as the grid always showed */
export function initialsFromName(name: string | null | undefined): string {
  return (name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((word) => word[0]!.toUpperCase())
    .join("")
}

function toInitials(name: string | null | undefined): ProviderInitials | null {
  const initials = initialsFromName(name)
  return initials ? { initials, name: name!.trim() } : null
}

/**
 * Who collected each day, by date. The initials are no longer typed by hand (they were never
 * saved): they come from the provider of the session.
 *
 * - Collected day: the provider of the record's appointment (by id, else that day's appointment).
 *   A `providerName` on the record wins when backend sends it.
 * - Baseline day: no appointment behind it, so only a `providerName` sent by backend can fill it.
 */
export function providerInitialsByDate(params: {
  records: ClientDataCollectionRecord[]
  appointments: Appointment[]
  appointmentsByDate: Map<string, Appointment>
  baselines?: ClientServicePlanItemBaseline[]
}): Map<string, ProviderInitials> {
  const { records, appointments, appointmentsByDate, baselines } = params
  const byId = new Map(appointments.map((a) => [a.id, a]))
  const result = new Map<string, ProviderInitials>()

  for (const record of records) {
    const dateKey = record.date.slice(0, 10)
    const appointment = (record.appointmentId && byId.get(record.appointmentId)) || appointmentsByDate.get(dateKey)
    const found = toInitials(record.providerName) ?? toInitials(appointment?.providerName)
    if (found) result.set(dateKey, found)
  }

  for (const baseline of baselines ?? []) {
    if (!baseline.date) continue
    const found = toInitials(baseline.providerName)
    if (found) result.set(getDateKey(parseLocalDate(baseline.date)), found)
  }

  return result
}

/** Distinct initials of the days on screen, for the header avatars */
export function staffInitials(days: Date[], byDate: Map<string, ProviderInitials>): string[] {
  const set = new Set<string>()
  for (const day of days) {
    const found = byDate.get(getDateKey(day))
    if (found) set.add(found.initials)
  }
  return Array.from(set)
}
