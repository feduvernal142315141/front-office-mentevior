import { describe, expect, it } from "vitest"
import {
  ACCESS_CHECK_MAX_DELAY_MS,
  ACCESS_EXPIRED_MESSAGE,
  canChangeDataCollection,
  formatAccessExpiredError,
  getDataCollectionAccessRemainingMs,
  getNextAccessCheckDelayMs,
  getNextAccessCheckDelayMsForAny,
  isAccessExpiryRejection,
  isDataCollectionAccessActive,
  isDataCollectionAccessExpired,
  QUICK_DURATION_OPTIONS,
} from "./access-window"

const NOW = new Date("2026-12-15T15:00:00.000Z")

describe("Data Collection Access window · SCRUM-309", () => {
  it("is active only while the expiry is in the future", () => {
    expect(isDataCollectionAccessActive("2026-12-18T15:00:00.000+00:00", NOW)).toBe(true)
    expect(isDataCollectionAccessActive("2026-12-15T15:00:00.000Z", NOW)).toBe(false)
    expect(isDataCollectionAccessActive("2026-12-14T10:00:00.000Z", NOW)).toBe(false)
    expect(isDataCollectionAccessActive(null, NOW)).toBe(false)
    expect(isDataCollectionAccessActive("not a date", NOW)).toBe(false)
  })

  it("an unblocked appointment can always change", () => {
    expect(canChangeDataCollection({ blocked: false }, NOW)).toBe(true)
    expect(canChangeDataCollection({}, NOW)).toBe(true)
  })

  it("a blocked appointment can change only with an active access", () => {
    expect(canChangeDataCollection({ blocked: true }, NOW)).toBe(false)
    expect(canChangeDataCollection({ blocked: true, dataCollectionAccessUntil: "2026-12-16T00:00:00Z" }, NOW)).toBe(true)
    expect(canChangeDataCollection({ blocked: true, dataCollectionAccessUntil: "2026-12-01T00:00:00Z" }, NOW)).toBe(false)
  })

  it("no appointment means no change", () => {
    expect(canChangeDataCollection(null, NOW)).toBe(false)
    expect(canChangeDataCollection(undefined, NOW)).toBe(false)
  })

  it("offers 1 to 3 days and 1 to 6 months", () => {
    expect(QUICK_DURATION_OPTIONS.map((o) => o.key)).toEqual([
      "Days-1", "Days-2", "Days-3",
      "Months-1", "Months-2", "Months-3", "Months-4", "Months-5", "Months-6",
    ])
    expect(QUICK_DURATION_OPTIONS[0].label).toBe("1 day")
    expect(QUICK_DURATION_OPTIONS[4].label).toBe("2 months")
  })
})

describe("Data Collection Access expiry while open · SCRUM-309", () => {
  const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs).toISOString()

  it("knows the time left and when an access ended", () => {
    expect(getDataCollectionAccessRemainingMs(at(90_000), NOW)).toBe(90_000)
    expect(getDataCollectionAccessRemainingMs(null, NOW)).toBeNull()
    expect(getDataCollectionAccessRemainingMs("not a date", NOW)).toBeNull()
    expect(isDataCollectionAccessExpired(at(-1), NOW)).toBe(true)
    expect(isDataCollectionAccessExpired(at(1), NOW)).toBe(false)
    expect(isDataCollectionAccessExpired(null, NOW)).toBe(false)
  })

  it("at the exact expiry instant the access is over", () => {
    const until = at(0)
    expect(isDataCollectionAccessActive(until, NOW)).toBe(false)
    expect(isDataCollectionAccessExpired(until, NOW)).toBe(true)
    expect(getNextAccessCheckDelayMs(until, NOW)).toBeNull()
    // One millisecond before, it still counts and the next check lands right on the end
    const before = new Date(NOW.getTime() - 1)
    expect(isDataCollectionAccessActive(until, before)).toBe(true)
    expect(getNextAccessCheckDelayMs(until, before)).toBe(1)
  })

  it("checks again when it ends, never later than the cap", () => {
    expect(getNextAccessCheckDelayMs(at(5_000), NOW)).toBe(5_000)
    expect(getNextAccessCheckDelayMs(at(ACCESS_CHECK_MAX_DELAY_MS + 1), NOW)).toBe(ACCESS_CHECK_MAX_DELAY_MS)
    expect(getNextAccessCheckDelayMs(null, NOW)).toBeNull()
    expect(getNextAccessCheckDelayMs("not a date", NOW)).toBeNull()
  })

  it("accesses of months stay far from the setTimeout limit", () => {
    // 6 months ≈ 1.6e10 ms, beyond 2^31-1 ms (≈ 24.8 days), which setTimeout would fire at once
    const sixMonths = "2027-06-15T15:00:00.000Z"
    expect(isDataCollectionAccessActive(sixMonths, NOW)).toBe(true)
    const delay = getNextAccessCheckDelayMs(sixMonths, NOW)
    expect(delay).toBe(ACCESS_CHECK_MAX_DELAY_MS)
    expect(delay!).toBeLessThan(2 ** 31 - 1)
  })

  it("with several accesses checks at the soonest active one", () => {
    expect(getNextAccessCheckDelayMsForAny([at(-10), null, at(20_000), at(7_000)], NOW)).toBe(7_000)
    expect(getNextAccessCheckDelayMsForAny([at(-10), null, undefined], NOW)).toBeNull()
    expect(getNextAccessCheckDelayMsForAny([], NOW)).toBeNull()
  })

  it("a 422 reads as expired only when the access ended or ends within 5 minutes", () => {
    expect(isAccessExpiryRejection(422, at(-1_000), NOW)).toBe(true)
    expect(isAccessExpiryRejection(422, at(0), NOW)).toBe(true)
    expect(isAccessExpiryRejection(422, at(4 * 60_000 + 59_999), NOW)).toBe(true)
    expect(isAccessExpiryRejection(422, at(5 * 60_000), NOW)).toBe(false)
    expect(isAccessExpiryRejection(422, at(3_600_000), NOW)).toBe(false)
    expect(isAccessExpiryRejection(422, null, NOW)).toBe(false)
    expect(isAccessExpiryRejection(400, at(-1_000), NOW)).toBe(false)
    expect(isAccessExpiryRejection(500, at(-1_000), NOW)).toBe(false)
    expect(isAccessExpiryRejection(null, at(-1_000), NOW)).toBe(false)
  })

  it("the expired message keeps the server's own words", () => {
    expect(formatAccessExpiredError("Access expired at 10:00")).toBe(`${ACCESS_EXPIRED_MESSAGE} (Access expired at 10:00)`)
    expect(formatAccessExpiredError("  ")).toBe(ACCESS_EXPIRED_MESSAGE)
    expect(formatAccessExpiredError(null)).toBe(ACCESS_EXPIRED_MESSAGE)
  })
})
