import { describe, expect, it } from "vitest"
import { toExpiration, validateDataCollectionAccessForm, type DataCollectionAccessFormValues } from "./form-rules"

const TODAY = "2026-12-15"
const VALID: DataCollectionAccessFormValues = {
  providerId: "p1",
  clientId: "c1",
  notesStartDate: "2026-11-01",
  notesEndDate: "2026-11-30",
  expirationMode: "duration",
  durationKey: "Days-3",
  expirationDate: "",
}

describe("Data Collection Access form · SCRUM-309", () => {
  it("accepts a complete form", () => {
    expect(validateDataCollectionAccessForm(VALID, TODAY)).toEqual({})
  })

  it("requires provider, client, range and expiration", () => {
    const errors = validateDataCollectionAccessForm(
      { ...VALID, providerId: "", clientId: "", notesStartDate: "", notesEndDate: "", durationKey: "" },
      TODAY,
    )
    expect(Object.keys(errors).sort()).toEqual(["clientId", "dateRange", "expiration", "providerId"])
  })

  it("accepts a single day and rejects an inverted range", () => {
    expect(validateDataCollectionAccessForm({ ...VALID, notesStartDate: "2026-11-10", notesEndDate: "2026-11-10" }, TODAY)).toEqual({})
    expect(
      validateDataCollectionAccessForm({ ...VALID, notesStartDate: "2026-11-30", notesEndDate: "2026-11-01" }, TODAY).dateRange,
    ).toBe("The start date must be on or before the end date")
  })

  it("an exact expiration date can be today but not earlier", () => {
    const byDate = { ...VALID, expirationMode: "date" as const, durationKey: "" }
    expect(validateDataCollectionAccessForm({ ...byDate, expirationDate: TODAY }, TODAY)).toEqual({})
    expect(validateDataCollectionAccessForm({ ...byDate, expirationDate: "2026-12-14" }, TODAY).expiration).toBe(
      "The expiration date cannot be in the past",
    )
    expect(validateDataCollectionAccessForm({ ...byDate, expirationDate: "" }, TODAY).expiration).toBe(
      "Select the expiration date",
    )
  })

  it("sends either the quick duration or the exact date", () => {
    expect(toExpiration(VALID)).toEqual({ kind: "duration", unit: "Days", value: 3 })
    expect(toExpiration({ ...VALID, durationKey: "Months-6" })).toEqual({ kind: "duration", unit: "Months", value: 6 })
    expect(toExpiration({ ...VALID, expirationMode: "date", expirationDate: "2026-12-31" })).toEqual({
      kind: "date",
      expirationDate: "2026-12-31",
    })
    expect(toExpiration({ ...VALID, durationKey: "Weeks-1" })).toBeNull()
  })
})
