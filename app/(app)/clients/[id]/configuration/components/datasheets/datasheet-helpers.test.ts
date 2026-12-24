import { describe, expect, it } from "vitest"
import type { Appointment } from "@/lib/types/appointment.types"
import { createEmptyIntervalDayEntry, intervalDayResult } from "./interval-datasheet.types"
import {
  appointmentIdForDate,
  missingAppointmentMessage,
  resolveSaveAppointments,
  saveErrorMessage,
  savedAppointmentsByDate,
} from "./appointments-for-dates"
import { computeGapDateKeys, earliestDate } from "./datasheet-utils"

describe("saving days without a session", () => {
  it("only sends the days linked to an appointment and names the rest", () => {
    const ids: Record<string, string | null> = { "2026-12-01": "a1", "2026-12-02": null, "2026-12-03": null }
    const { linked, withoutAppointment } = resolveSaveAppointments(Object.keys(ids), (key) => ids[key])
    expect(linked).toEqual([{ dateKey: "2026-12-01", appointmentId: "a1" }])
    expect(withoutAppointment).toEqual(["2026-12-02", "2026-12-03"])
    expect(missingAppointmentMessage(withoutAppointment)).toBe(
      "Dec 2, Dec 3 have no appointment, so those days were not saved. Create the appointment first.",
    )
    expect(missingAppointmentMessage(["2026-12-02"])).toBe(
      "Dec 2 has no appointment, so that day was not saved. Create the appointment first.",
    )
  })

  it("shows backend's reason when the save fails", () => {
    expect(saveErrorMessage(new Error("Regularize the legacy baseline configuration before recording results."), "x")).toBe(
      "Regularize the legacy baseline configuration before recording results.",
    )
    expect(saveErrorMessage("boom", "Failed to save the baseline")).toBe("Failed to save the baseline")
  })
})
import { dateKeyWithin, mergeSavedEntries, mergeSavedSnapshot } from "./merge-saved-records"
import { savedRecordForDate } from "./appointments-for-dates"

describe("a day that is no longer in backend", () => {
  const isSame = (a?: number, b?: number) => (a ?? 0) === (b ?? 0)
  const isLoadedDate = dateKeyWithin({ startDate: "2026-07-26", endDate: "2026-08-01" })!

  it("stops showing its old value when its window is reloaded (cleared or moved day)", () => {
    const current = { "2026-07-27": 10, "2026-07-28": 11, "2026-07-19": 13 }
    const saved = { "2026-07-27": 10, "2026-07-28": 11, "2026-07-19": 13 }
    const loaded = { "2026-07-27": 10 }
    expect(mergeSavedEntries({ current, saved, loaded, isSame, isLoadedDate })).toEqual({
      "2026-07-27": 10,
      // outside the window: untouched
      "2026-07-19": 13,
    })
    expect(mergeSavedSnapshot({ saved, loaded, isLoadedDate })).toEqual({ "2026-07-27": 10, "2026-07-19": 13 })
  })

  it("keeps a day the user is editing", () => {
    const merged = mergeSavedEntries({
      current: { "2026-07-28": 12 },
      saved: { "2026-07-28": 11 },
      loaded: {},
      isSame,
      isLoadedDate,
    })
    expect(merged).toEqual({ "2026-07-28": 12 })
  })

  it("without a known window nothing is dropped", () => {
    expect(mergeSavedEntries({ current: { "2026-07-28": 11 }, saved: { "2026-07-28": 11 }, loaded: {}, isSame })).toEqual({
      "2026-07-28": 11,
    })
  })

  it("Clear day removes the record the day shows (the last one)", () => {
    const records = [
      { id: "a", date: "2026-07-28T00:00:00" },
      { id: "b", date: "2026-07-28" },
      { id: "c", date: "2026-07-29" },
    ]
    expect(savedRecordForDate(records, "2026-07-28")?.id).toBe("b")
    expect(savedRecordForDate(records, "2026-07-30")).toBeNull()
  })
})

import { initialsFromName, providerInitialsByDate } from "./provider-initials"
import { dailyAveragePercentFromIntervals, isValidDailyAveragePercent } from "@/lib/utils/daily-average-percent"

describe("dailyAveragePercentFromIntervals", () => {
  it("turns the day's + into a Daily Average % the backend contract accepts", () => {
    expect(dailyAveragePercentFromIntervals(4, 10)).toBe("40")
    expect(dailyAveragePercentFromIntervals(1, 3)).toBe("33.33")
    expect(dailyAveragePercentFromIntervals(0, 10)).toBe("0")
    expect(dailyAveragePercentFromIntervals(12, 10)).toBe("100")
    expect(dailyAveragePercentFromIntervals(2, 0)).toBeNull()
    // Same as backend's value × 100 / N, 2 decimals HALF_UP (422 otherwise)
    expect(dailyAveragePercentFromIntervals(1, 32)).toBe("3.13")
    expect(dailyAveragePercentFromIntervals(1, 160)).toBe("0.63")
    expect(dailyAveragePercentFromIntervals(2, 3)).toBe("66.67")
    for (let n = 1; n <= 60; n++) {
      for (let p = 0; p <= n; p++) expect(isValidDailyAveragePercent(dailyAveragePercentFromIntervals(p, n))).toBe(true)
    }
  })
})

const appointment = (id: string, providerName?: string) => ({ id, providerName }) as Appointment

describe("intervalDayResult", () => {
  it("a day scored all − is a 0 % result, an empty day is no result", () => {
    const empty = createEmptyIntervalDayEntry(4)
    expect(intervalDayResult(undefined)).toBeNull()
    expect(intervalDayResult(empty)).toBeNull()
    expect(intervalDayResult({ ...empty, intervals: ["-", "-", "-", "-"] })).toBe(0)
    expect(intervalDayResult({ ...empty, intervals: ["+", "-", null, "+"] })).toBe(2)
  })
})

describe("appointmentIdForDate", () => {
  const byDate = new Map([
    ["2026-12-01", appointment("a1")],
    ["2026-12-02", appointment("a2")],
  ])

  it("the opened appointment only owns its own date", () => {
    expect(appointmentIdForDate("2026-12-01", byDate, { id: "opened", date: "2026-12-01T00:00:00" })).toBe("opened")
    expect(appointmentIdForDate("2026-12-02", byDate, { id: "opened", date: "2026-12-01" })).toBe("a2")
    expect(appointmentIdForDate("2026-12-03", byDate, { id: "opened", date: "2026-12-01" })).toBeNull()
  })

  it("without an opened appointment each date uses its own", () => {
    expect(appointmentIdForDate("2026-12-01", byDate)).toBe("a1")
  })

  it("a date that already has a record is saved over that same record", () => {
    const saved = savedAppointmentsByDate([
      { date: "2026-12-02T00:00:00", appointmentId: "old" },
      { date: "2026-12-02", appointmentId: "shown" },
      { date: "2026-12-04", appointmentId: null },
    ])
    expect(appointmentIdForDate("2026-12-02", byDate, undefined, saved)).toBe("shown")
    expect(appointmentIdForDate("2026-12-01", byDate, undefined, saved)).toBe("a1")
    expect(appointmentIdForDate("2026-12-02", byDate, { id: "opened", date: "2026-12-02" }, saved)).toBe("opened")
  })
})

describe("provider initials", () => {
  it("builds up to three letters from the name", () => {
    expect(initialsFromName("Frank Hernandez Duvernal")).toBe("FHD")
    expect(initialsFromName("  rose  reytor ")).toBe("RR")
    expect(initialsFromName("")).toBe("")
  })

  it("takes the provider of each record's session; baselines only with a name from backend", () => {
    const map = providerInitialsByDate({
      records: [
        { id: "r1", appointmentId: "a1", clientServicePlanCategoryItemId: "i", value: 3, date: "2026-12-01" },
        { id: "r2", appointmentId: "missing", clientServicePlanCategoryItemId: "i", value: 3, date: "2026-12-02" },
        { id: "r3", appointmentId: "a1", clientServicePlanCategoryItemId: "i", value: 3, date: "2026-12-03", providerName: "Maria Lopez" },
      ],
      appointments: [appointment("a1", "Ana Perez")],
      appointmentsByDate: new Map([["2026-12-02", appointment("a2", "Luis Diaz")]]),
      baselines: [
        { id: "b1", date: "2026-11-01", value: 2, periodCatalogId: "", show: true, providerName: "Rose Reytor" },
        { id: "b2", date: "2026-11-02", value: 1, periodCatalogId: "", show: true },
      ],
    })
    expect(map.get("2026-12-01")).toEqual({ initials: "AP", name: "Ana Perez" })
    expect(map.get("2026-12-02")).toEqual({ initials: "LD", name: "Luis Diaz" })
    expect(map.get("2026-12-03")).toEqual({ initials: "ML", name: "Maria Lopez" })
    expect(map.get("2026-11-01")).toEqual({ initials: "RR", name: "Rose Reytor" })
    expect(map.get("2026-11-02")).toBeUndefined()
  })
})

describe("days the grid hides before treatment (SCRUM-312)", () => {
  const baselines = [{ date: "2026-08-24" }, { date: "2026-08-26" }]
  const objectives = [{ startDate: "2026-09-01" }]

  it("hides the days among the baselines and up to the first STO's Start date", () => {
    const gaps = computeGapDateKeys(baselines, objectives)
    expect([...gaps].sort()).toEqual([
      "2026-08-25", "2026-08-27", "2026-08-28", "2026-08-29", "2026-08-30", "2026-08-31",
    ])
  })

  it("keeps a day with data saved before treatment, so it can be reviewed or cleared", () => {
    const gaps = computeGapDateKeys(baselines, objectives, new Set(["2026-08-28"]))
    expect(gaps.has("2026-08-28")).toBe(false)
    expect(gaps.has("2026-08-29")).toBe(true)
  })

  it("lets the grid reach data older than the first baseline", () => {
    const first = earliestDate(new Date(2026, 7, 24), new Date(2026, 9, 14), undefined)
    expect(first).toEqual(new Date(2026, 7, 24))
    expect(earliestDate(new Date(2026, 10, 25), new Date(2026, 9, 14))).toEqual(new Date(2026, 9, 14))
    expect(earliestDate()).toBeUndefined()
  })
})
