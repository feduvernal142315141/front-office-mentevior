import type { ClientServicePlanItemBaseline } from "@/lib/types/client-service-plan.types"
import type { UpdateBaselineValueEntry } from "@/lib/modules/client-service-plan/services/client-data-collection.service"
import type { ChartLiveEntry, ChartRecord } from "./types"

type BaselineDates = { date?: string }[] | undefined

/**
 * Grids that use 0 as "empty cell" (Frequency, Rate, Percentage): a zero only counts when
 * that day already has a saved record.
 */
export function liveFromCounts(
  entries: Record<string, { occurrences: number; environmentalNote: string }>,
  savedRecords: ChartRecord[],
  baselines: BaselineDates,
): Record<string, ChartLiveEntry> {
  const saved = new Set(savedRecords.map((r) => r.date.slice(0, 10)))
  return liveFromEntries(
    entries,
    (entry, key) => (entry.occurrences > 0 || saved.has(key) ? entry.occurrences : null),
    baselines,
  )
}

/**
 * Turns grid cells into live chart entries; `valueOf` returns null for an empty cell. On a
 * baseline day the cell edits the baseline (see `editedBaselineValues`), so it carries no
 * collected value — only its note.
 */
export function liveFromEntries<T extends { environmentalNote: string }>(
  entries: Record<string, T>,
  valueOf: (entry: T, dateKey: string) => number | null,
  baselines: BaselineDates,
): Record<string, ChartLiveEntry> {
  const baselineKeys = new Set((baselines ?? []).map((b) => b.date?.slice(0, 10)))
  return Object.fromEntries(
    Object.entries(entries).map(([key, entry]) => [
      key,
      { value: baselineKeys.has(key) ? null : valueOf(entry, key), note: entry.environmentalNote },
    ]),
  )
}

/**
 * Baseline values that differ from the stored ones. Untouched baselines are left out so the
 * chart keeps using the backend's converted value (`normalizedValue`) for them.
 */
export function editedBaselineValues(
  changes: UpdateBaselineValueEntry[],
  baselines: ClientServicePlanItemBaseline[] | undefined,
): Map<string, number> {
  const stored = new Map((baselines ?? []).map((b) => [b.id, b.value]))
  const edits = new Map<string, number>()
  for (const change of changes) {
    if (change.value != null && change.value !== stored.get(change.id)) edits.set(change.id, change.value)
  }
  return edits
}

/** Later sources win: pass the freshest records last */
export function mergeChartRecords(...sources: ChartRecord[][]): ChartRecord[] {
  const byDate = new Map<string, ChartRecord>()
  for (const records of sources) {
    for (const record of records) byDate.set(record.date.slice(0, 10), record)
  }
  return [...byDate.values()]
}
