import { describe, expect, it } from "vitest"
import { deriveNoteStatusInfo } from "./useNoteStatus"

const NOW = new Date("2026-12-15T15:00:00.000Z")
const ENDED = "2026-12-15T14:59:00.000Z"
const ACTIVE = "2026-12-18T15:00:00.000Z"

describe("deriveNoteStatusInfo · access expired while open (SCRUM-309)", () => {
  it("a closed note whose access ended here turns read only with a persistent warning", () => {
    const info = deriveNoteStatusInfo("close", false, ENDED, NOW, true)
    expect(info.isDataCollectionAccessExpired).toBe(true)
    expect(info.isDataCollectionEditable).toBe(false)
    expect(info.canSave).toBe(false)
    expect(info.isDataCollectionUnlocked).toBe(false)
    expect(info.bannerVariant).toBe("danger")
    expect(info.bannerMessage).toMatch(/^Data collection access expired on /)
  })

  it("a save rejected as expired closes it even before the clock ends", () => {
    const info = deriveNoteStatusInfo("lock", false, ACTIVE, NOW, true)
    expect(info.isDataCollectionAccessExpired).toBe(true)
    expect(info.canSave).toBe(false)
  })

  it("an active access still unlocks the Data Collection", () => {
    const info = deriveNoteStatusInfo("close", false, ACTIVE, NOW)
    expect(info.isDataCollectionUnlocked).toBe(true)
    expect(info.isDataCollectionAccessExpired).toBe(false)
  })

  it("nothing changes for open notes or notes without access", () => {
    for (const status of ["read", "active"] as const) {
      expect(deriveNoteStatusInfo(status, false, ENDED, NOW, true)).toEqual(deriveNoteStatusInfo(status, false))
    }
    // An access already ended on load counts as no access, as before
    expect(deriveNoteStatusInfo("close", true, ENDED, NOW)).toEqual(deriveNoteStatusInfo("close", true))
    expect(deriveNoteStatusInfo("lock", false, null, NOW).isDataCollectionAccessExpired).toBe(false)
  })
})
