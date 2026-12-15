import { describe, expect, it } from "vitest"
import { normalizeAdditionalFields, additionalFieldsPayload, ADDITIONAL_SECTIONS } from "./additional-fields"

describe("assessment additional fields", () => {
  it("returns all eight arrays for old assessments", () => {
    const fields = normalizeAdditionalFields(undefined)
    expect(Object.keys(fields)).toEqual(ADDITIONAL_SECTIONS)
    expect(Object.values(fields).every(rows => rows.length === 0)).toBe(true)
  })

  it("uses array order, preserves editor identity and strips UI data from the request", () => {
    const fields = normalizeAdditionalFields({ crisisProcedures: [
      { id: "second", clientKey: "stable-key", title: " Second ", content: "<p>Second</p>", sortOrder: 50 },
      { id: null, title: "First", content: "<p>First</p>", sortOrder: 0 },
    ] })
    expect(fields.crisisProcedures.map(row => row.sortOrder)).toEqual([0, 1])
    expect(fields.crisisProcedures[0].clientKey).toBe("stable-key")
    expect(additionalFieldsPayload(fields).crisisProcedures).toEqual([
      { id: "second", title: "Second", content: "<p>Second</p>", sortOrder: 0 },
      { id: null, title: "First", content: "<p>First</p>", sortOrder: 1 },
    ])
  })

  it("copies reassessment fields without reusing persisted IDs", () => {
    const original = { coordinationOfCare: [{ id: "old", title: "Care", content: "<p>Care</p>" }] }
    expect(normalizeAdditionalFields(original, true).coordinationOfCare[0].id).toBeNull()
    expect(original.coordinationOfCare[0].id).toBe("old")
  })
})
