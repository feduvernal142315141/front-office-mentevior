/** One page of a paginated list (pages start at 0, as in /member-users) */
export type PageFetcher<T> = (page: number, pageSize: number) => Promise<{ items: T[]; totalCount: number }>

/** Hard stop against anomalous responses (a page that never ends or a wrong total) */
export const ALL_PAGES_MAX_PAGES = 50

/**
 * Loads every page of a list, without repeating an id. Stops at a short page, once `totalCount` is
 * covered, when a page brings nothing new (the server repeating itself) or after `maxPages`.
 */
export async function collectAllPages<T extends { id: string }>(
  fetchPage: PageFetcher<T>,
  { pageSize = 100, maxPages = ALL_PAGES_MAX_PAGES }: { pageSize?: number; maxPages?: number } = {},
): Promise<T[]> {
  const byId = new Map<string, T>()
  for (let page = 0; page < maxPages; page++) {
    const { items, totalCount } = await fetchPage(page, pageSize)
    let added = 0
    for (const item of items) {
      if (!item?.id || byId.has(item.id)) continue
      byId.set(item.id, item)
      added++
    }
    if (items.length < pageSize || added === 0) break
    if (totalCount > 0 && (page + 1) * pageSize >= totalCount) break
  }
  return [...byId.values()]
}
