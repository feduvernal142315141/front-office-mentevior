import { describe, expect, it } from "vitest"
import { deriveNoteStatusInfo } from "./useNoteStatus"

const NOW = new Date("2026-12-15T15:00:00.000Z")
const UNTIL = "2026-12-18T15:00:00.000Z"

describe("deriveNoteStatusInfo with Data Collection Access · SCRUM-309", () => {
  it.each(["close", "lock"] as const)("an active access opens only data collection on a %s note", (status) => {
    const info = deriveNoteStatusInfo(status, false, UNTIL, NOW)
    expect(info.isDataCollectionUnlocked).toBe(true)
    expect(info.isDataCollectionEditable).toBe(true)
    expect(info.canSave).toBe(true)
    expect(info.isFormEditable).toBe(false)
    expect(info.status).toBe(status)
    expect(info.bannerMessage).toContain("Data collection unlocked until")
  })

  it("an expired access keeps the note closed", () => {
    const info = deriveNoteStatusInfo("lock", false, "2026-12-14T00:00:00.000Z", NOW)
    expect(info.isDataCollectionUnlocked).toBe(false)
    expect(info.isDataCollectionEditable).toBe(false)
    expect(info.canSave).toBe(false)
  })

  it("keeps the admin actions of a closed note", () => {
    const info = deriveNoteStatusInfo("close", true, UNTIL, NOW)
    expect(info.canLock).toBe(true)
    expect(info.canActivate).toBe(true)
  })

  it("does not change read or active notes", () => {
    expect(deriveNoteStatusInfo("active", false, UNTIL, NOW).isDataCollectionUnlocked).toBe(false)
    expect(deriveNoteStatusInfo("read", false, UNTIL, NOW).isFormEditable).toBe(false)
  })
})
