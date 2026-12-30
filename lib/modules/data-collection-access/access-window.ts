import type { DataCollectionAccessDurationUnit } from "@/lib/types/data-collection-access.types"

/**
 * Data Collection Access (SCRUM-309). A blocked appointment (Close or Lock note) rejects Data
 * Collection changes unless backend sends `dataCollectionAccessUntil`: the expiry of an active
 * access that covers it for the current user. Backend re-checks on every save and answers 422
 * once it expires, so a past value counts as no access.
 */
export function isDataCollectionAccessActive(
  dataCollectionAccessUntil: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!dataCollectionAccessUntil) return false
  const until = new Date(dataCollectionAccessUntil)
  return !Number.isNaN(until.getTime()) && until.getTime() > now.getTime()
}

/** Whether Data Collection can change on this appointment: not blocked, or unlocked by an access. */
export function canChangeDataCollection(
  appointment: { blocked?: boolean; dataCollectionAccessUntil?: string | null } | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!appointment) return false
  if (!appointment.blocked) return true
  return isDataCollectionAccessActive(appointment.dataCollectionAccessUntil, now)
}

/**
 * "Dec 18, 2026 at 10:00 AM CST", in the company time zone. `undefined` means the zone is still
 * loading: no time is shown. `null` means there is none: UTC, saying so. Never the browser's zone.
 */
export function formatAccessDateTime(value: string | null | undefined, timeZone: string | null | undefined): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  if (timeZone === undefined) return "(loading time…)"
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone ?? "UTC",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZoneName: "short",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  )
  const text = `${parts.month} ${parts.day}, ${parts.year} at ${parts.hour}:${parts.minute} ${parts.dayPeriod} ${parts.timeZoneName}`
  return timeZone === null ? `${text} (company time zone unavailable)` : text
}

/** The active access that ends first among the blocked appointments; null when there is none */
export function soonestActiveAccessUntil(
  appointments: readonly { blocked?: boolean; dataCollectionAccessUntil?: string | null }[],
  now: Date = new Date(),
): string | null {
  let soonest: string | null = null
  for (const { blocked, dataCollectionAccessUntil: until } of appointments) {
    if (!blocked || !until || !isDataCollectionAccessActive(until, now)) continue
    if (!soonest || new Date(until).getTime() < new Date(soonest).getTime()) soonest = until
  }
  return soonest
}

export interface QuickDurationOption {
  key: string
  label: string
  unit: DataCollectionAccessDurationUnit
  value: number
}

/** The quick durations the story lists: 1, 2 or 3 days and 1 to 6 months */
export const QUICK_DURATION_OPTIONS: QuickDurationOption[] = [
  ...[1, 2, 3].map((value) => ({
    key: `Days-${value}`,
    label: `${value} day${value > 1 ? "s" : ""}`,
    unit: "Days" as const,
    value,
  })),
  ...[1, 2, 3, 4, 5, 6].map((value) => ({
    key: `Months-${value}`,
    label: `${value} month${value > 1 ? "s" : ""}`,
    unit: "Months" as const,
    value,
  })),
]

/** Longest wait between two checks of an open access: keeps setTimeout far from its 2^31-1 ms limit. */
export const ACCESS_CHECK_MAX_DELAY_MS = 60_000

/** A 422 counts as an expired access only when the access ended or ends within this margin. */
export const ACCESS_EXPIRY_MARGIN_MS = 5 * 60_000

/** Milliseconds until the access ends (<= 0 once ended); null when there is no valid access date. */
export function getDataCollectionAccessRemainingMs(
  dataCollectionAccessUntil: string | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!dataCollectionAccessUntil) return null
  const until = new Date(dataCollectionAccessUntil).getTime()
  if (Number.isNaN(until)) return null
  return until - now.getTime()
}

/** Whether there was an access and it already ended (at the exact expiry instant it counts as ended). */
export function isDataCollectionAccessExpired(
  dataCollectionAccessUntil: string | null | undefined,
  now: Date = new Date(),
): boolean {
  const remaining = getDataCollectionAccessRemainingMs(dataCollectionAccessUntil, now)
  return remaining !== null && remaining <= 0
}

/**
 * Delay before checking the access again: the time left, capped at ACCESS_CHECK_MAX_DELAY_MS.
 * null when there is nothing to watch (no access, invalid date or already ended).
 */
export function getNextAccessCheckDelayMs(
  dataCollectionAccessUntil: string | null | undefined,
  now: Date = new Date(),
): number | null {
  const remaining = getDataCollectionAccessRemainingMs(dataCollectionAccessUntil, now)
  if (remaining === null || remaining <= 0) return null
  return Math.min(remaining, ACCESS_CHECK_MAX_DELAY_MS)
}

/** The soonest check among several accesses (e.g. the appointments of a datasheet); null if none is active. */
export function getNextAccessCheckDelayMsForAny(
  dataCollectionAccessUntils: readonly (string | null | undefined)[],
  now: Date = new Date(),
): number | null {
  let soonest: number | null = null
  for (const until of dataCollectionAccessUntils) {
    const delay = getNextAccessCheckDelayMs(until, now)
    if (delay !== null && (soonest === null || delay < soonest)) soonest = delay
  }
  return soonest
}

/**
 * Whether a failed Data Collection save should read as an expired access: only a 422 while the
 * access already ended or ends within ACCESS_EXPIRY_MARGIN_MS. Any other error keeps its own message.
 */
export function isAccessExpiryRejection(
  status: number | null | undefined,
  dataCollectionAccessUntil: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (status !== 422) return false
  const remaining = getDataCollectionAccessRemainingMs(dataCollectionAccessUntil, now)
  return remaining !== null && remaining < ACCESS_EXPIRY_MARGIN_MS
}

export const UNSAVED_WITHOUT_ACCESS_MESSAGE =
  "Your entries are still here, but they cannot be saved without an active Data Collection access."

export const ACCESS_EXPIRED_MESSAGE =
  "Your Data Collection access for this appointment has expired. Your entries are still visible but can no longer be saved. Ask an administrator to grant access again."

/** Error text for a save rejected because the access expired, keeping the server's own message. */
export function formatAccessExpiredError(serverMessage?: string | null): string {
  const detail = serverMessage?.trim()
  return detail && detail !== ACCESS_EXPIRED_MESSAGE ? `${ACCESS_EXPIRED_MESSAGE} (${detail})` : ACCESS_EXPIRED_MESSAGE
}
