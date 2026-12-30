import { beforeEach, describe, expect, it, vi } from "vitest"

const get = vi.fn()
vi.mock("@/lib/services/baseService", () => ({ serviceGetSilent: (...args: unknown[]) => get(...args) }))

import { formatAccessDateTime, soonestActiveAccessUntil } from "./access-window"
import { extractCompanyTimeZone, getCompanyTimeZone } from "./company-time-zone"
import { deriveNoteStatusInfo } from "@/app/(app)/session-note/hooks/useNoteStatus"

const UNTIL = "2026-12-18T16:00:00.000Z"

describe("Data Collection Access times in the company zone · SCRUM-309", () => {
  beforeEach(() => get.mockReset())

  it("shows the same instant in two zones, naming each one", () => {
    expect(formatAccessDateTime(UNTIL, "America/Managua")).toBe("Dec 18, 2026 at 10:00 AM CST")
    expect(formatAccessDateTime(UNTIL, "America/New_York")).toBe("Dec 18, 2026 at 11:00 AM EST")
  })

  it("follows daylight saving of the company zone", () => {
    expect(formatAccessDateTime("2026-07-18T16:00:00.000Z", "America/New_York")).toBe("Jul 18, 2026 at 12:00 PM EDT")
  })

  it("without a company zone reads in UTC and says the zone is unavailable", () => {
    expect(formatAccessDateTime(UNTIL, null)).toBe("Dec 18, 2026 at 4:00 PM UTC (company time zone unavailable)")
    expect(formatAccessDateTime(null, "America/Managua")).toBe("—")
  })

  it("shows no time and no warning while the zone is loading", () => {
    expect(formatAccessDateTime(UNTIL, undefined)).toBe("(loading time…)")
    const info = deriveNoteStatusInfo("close", false, UNTIL, new Date("2026-12-15T00:00:00Z"), false, undefined)
    expect(info.bannerMessage).toBe("Data collection unlocked until (loading time…)")
  })

  it("the note banner uses the company zone", () => {
    const info = deriveNoteStatusInfo("close", false, UNTIL, new Date("2026-12-15T00:00:00Z"), false, "America/New_York")
    expect(info.bannerMessage).toBe("Data collection unlocked until Dec 18, 2026 at 11:00 AM EST")
  })

  it("reads only timeZone, plain or wrapped in data", () => {
    expect(extractCompanyTimeZone({ timeZone: "America/Managua" })).toBe("America/Managua")
    expect(extractCompanyTimeZone({ success: true, data: { timeZone: "America/New_York" } })).toBe("America/New_York")
    expect(extractCompanyTimeZone({ data: { timezone: "America/New_York" } })).toBeNull()
    expect(extractCompanyTimeZone({ timeZone: "Not/AZone" })).toBeNull()
    expect(extractCompanyTimeZone({ timeZone: "+05:00" })).toBeNull()
    expect(extractCompanyTimeZone(null)).toBeNull()
  })

  it("asks GET /company/by-auth-token and reports a missing zone", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    get.mockResolvedValueOnce({ status: 200, data: { data: { timeZone: "America/Managua" } } })
    expect(await getCompanyTimeZone()).toBe("America/Managua")
    expect(get).toHaveBeenCalledWith("/company/by-auth-token")
    get.mockResolvedValueOnce(undefined)
    expect(await getCompanyTimeZone()).toBeNull()
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it("picks the access of a blocked session that ends first", () => {
    const now = new Date("2026-12-15T00:00:00Z")
    expect(
      soonestActiveAccessUntil(
        [
          { blocked: false, dataCollectionAccessUntil: "2026-12-16T00:00:00Z" },
          { blocked: true, dataCollectionAccessUntil: "2026-12-10T00:00:00Z" },
          { blocked: true, dataCollectionAccessUntil: "2026-12-20T00:00:00Z" },
          { blocked: true, dataCollectionAccessUntil: UNTIL },
        ],
        now,
      ),
    ).toBe(UNTIL)
    expect(soonestActiveAccessUntil([{ blocked: true }], now)).toBeNull()
  })
})
