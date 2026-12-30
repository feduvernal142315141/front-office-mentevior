/**
 * Saves each day on its own and reports which ones backend accepted, so a partial failure can
 * commit those and keep only the rest pending.
 */
export async function saveDays<T extends { dateKey: string }>(
  days: T[],
  send: (day: T) => Promise<unknown>,
): Promise<{ saved: string[]; failed: string[]; error: unknown }> {
  const results = await Promise.allSettled(days.map(async (day) => send(day)))
  const saved: string[] = []
  const failed: string[] = []
  let error: unknown = null
  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      saved.push(days[index].dateKey)
      return
    }
    failed.push(days[index].dateKey)
    error ??= result.reason
  })
  return { saved, failed, error }
}

/** Moves only the saved dates into the saved reference; the others keep looking unsaved */
export function commitSavedDates<T>(
  reference: Record<string, T>,
  sent: Record<string, T>,
  dateKeys: string[],
): Record<string, T> {
  const next = { ...reference }
  for (const dateKey of dateKeys) {
    if (sent[dateKey] !== undefined) next[dateKey] = sent[dateKey]
  }
  return next
}
