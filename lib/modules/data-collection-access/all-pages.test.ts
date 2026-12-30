import { describe, expect, it } from "vitest"
import { collectAllPages, type PageFetcher } from "./all-pages"

type User = { id: string; name: string }

function users(from: number, count: number): User[] {
  return Array.from({ length: count }, (_, i) => ({ id: `u${from + i}`, name: `User ${from + i}` }))
}

/** A server holding `total` users, recording the pages asked for */
function server(total: number) {
  const pages: number[] = []
  const fetchPage: PageFetcher<User> = async (page, pageSize) => {
    pages.push(page)
    const start = page * pageSize
    return { items: users(start, Math.max(0, Math.min(pageSize, total - start))), totalCount: total }
  }
  return { fetchPage, pages }
}

describe("collectAllPages · SCRUM-309 provider list", () => {
  it("loads every page past the first 100", async () => {
    const { fetchPage, pages } = server(234)
    const list = await collectAllPages(fetchPage, { pageSize: 100 })
    expect(list).toHaveLength(234)
    expect(list[0].id).toBe("u0")
    expect(list[233].id).toBe("u233")
    expect(pages).toEqual([0, 1, 2])
  })

  it("an exact multiple stops once the total is covered", async () => {
    const { fetchPage, pages } = server(200)
    expect(await collectAllPages(fetchPage, { pageSize: 100 })).toHaveLength(200)
    expect(pages).toEqual([0, 1])
  })

  it("a single short page is enough", async () => {
    const { fetchPage, pages } = server(7)
    expect(await collectAllPages(fetchPage, { pageSize: 100 })).toHaveLength(7)
    expect(pages).toEqual([0])
  })

  it("drops repeated users across pages", async () => {
    const fetchPage: PageFetcher<User> = async (page) =>
      page === 0
        ? { items: users(0, 3), totalCount: 5 }
        : { items: [...users(2, 1), ...users(3, 2)], totalCount: 5 }
    const list = await collectAllPages(fetchPage, { pageSize: 3 })
    expect(list.map((u) => u.id)).toEqual(["u0", "u1", "u2", "u3", "u4"])
  })

  it("stops when the server keeps sending the same page", async () => {
    const pages: number[] = []
    const fetchPage: PageFetcher<User> = async (page) => {
      pages.push(page)
      return { items: users(0, 10), totalCount: 0 }
    }
    expect(await collectAllPages(fetchPage, { pageSize: 10 })).toHaveLength(10)
    expect(pages).toEqual([0, 1])
  })

  it("never asks more than the page limit, even with a wrong total", async () => {
    const pages: number[] = []
    const fetchPage: PageFetcher<User> = async (page, pageSize) => {
      pages.push(page)
      return { items: users(page * pageSize, pageSize), totalCount: 0 }
    }
    expect(await collectAllPages(fetchPage, { pageSize: 10, maxPages: 4 })).toHaveLength(40)
    expect(pages).toEqual([0, 1, 2, 3])
  })
})
