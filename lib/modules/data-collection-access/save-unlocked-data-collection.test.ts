import { describe, expect, it } from "vitest"
import type { AppointmentNoteCategory, AppointmentNoteCategoryItem } from "@/lib/types/appointment-note.types"
import { ClientDataCollectionRequestError } from "@/lib/modules/client-service-plan/services/client-data-collection-values.service"
import { ACCESS_EXPIRED_MESSAGE } from "./access-window"
import { diffUnlockedDataCollection, getUnlockedSaveError } from "./save-unlocked-data-collection"

describe("getUnlockedSaveError · SCRUM-309", () => {
  const NOW = new Date("2026-12-15T15:00:00.000Z")
  const ENDED = "2026-12-15T14:59:00.000Z"
  const ENDS_SOON = "2026-12-15T15:03:00.000Z"
  const ENDS_LATER = "2026-12-15T18:00:00.000Z"

  it("a 422 near or past the end reads as an expired access, keeping the server message", () => {
    const error = new ClientDataCollectionRequestError("Data collection access expired", 422)
    expect(getUnlockedSaveError(error, ENDED, NOW)).toEqual({
      message: `${ACCESS_EXPIRED_MESSAGE} (Data collection access expired)`,
      accessExpired: true,
    })
    expect(getUnlockedSaveError(error, ENDS_SOON, NOW).accessExpired).toBe(true)
  })

  it("a 422 with time left keeps its own message", () => {
    const error = new ClientDataCollectionRequestError("Value out of range", 422)
    expect(getUnlockedSaveError(error, ENDS_LATER, NOW)).toEqual({ message: "Value out of range", accessExpired: false })
  })

  it("other errors keep their message", () => {
    expect(getUnlockedSaveError(new ClientDataCollectionRequestError("Server error", 500), ENDED, NOW))
      .toEqual({ message: "Server error", accessExpired: false })
    expect(getUnlockedSaveError(new Error("Network down"), ENDED, NOW))
      .toEqual({ message: "Network down", accessExpired: false })
    expect(getUnlockedSaveError("boom", ENDED, NOW))
      .toEqual({ message: "Failed to save data collection", accessExpired: false })
  })
})

function item(id: string, value: number | null, dataCollectionId: string | null, env: string | null = null) {
  return { id, name: id, dataCollectionId, value, environmentalChange: env } as AppointmentNoteCategoryItem
}

const CATEGORIES = [
  { id: "cat", name: "Behaviors", items: [item("a", 3, "rec-a"), item("b", 5, "rec-b", "Noise"), item("c", null, null), item("d", 2, "rec-d")] },
] as unknown as AppointmentNoteCategory[]

describe("diffUnlockedDataCollection · SCRUM-309", () => {
  it("sends only the items that changed", () => {
    const changes = diffUnlockedDataCollection(CATEGORIES, {
      a: { value: 4, environmentalChange: "" },
      b: { value: 5, environmentalChange: "Noise" },
      c: { value: null, environmentalChange: "" },
    })
    expect(changes).toEqual({ upserts: [{ itemId: "a", value: 4, environmentalChange: null }], deletes: [] })
  })

  it("an environmental change alone is saved", () => {
    const changes = diffUnlockedDataCollection(CATEGORIES, { b: { value: 5, environmentalChange: " New room " } })
    expect(changes.upserts).toEqual([{ itemId: "b", value: 5, environmentalChange: "New room" }])
  })

  it("emptying a saved value deletes its record; an unsaved empty item is ignored", () => {
    const changes = diffUnlockedDataCollection(CATEGORIES, {
      d: { value: null, environmentalChange: "" },
      c: { value: null, environmentalChange: "x" },
    })
    expect(changes.deletes).toEqual(["rec-d"])
    expect(changes.upserts).toEqual([])
  })

  it("skips items whose treatment had not started", () => {
    const changes = diffUnlockedDataCollection(CATEGORIES, { a: { value: 9, environmentalChange: "" } }, new Set(["a"]))
    expect(changes).toEqual({ upserts: [], deletes: [] })
  })
})
