import { describe, expect, it, vi } from "vitest"
import { commitSavedDates, saveDays } from "./save-days"

const DAYS = [{ dateKey: "2026-12-14" }, { dateKey: "2026-12-15" }, { dateKey: "2026-12-16" }]

describe("datasheet partial save · SCRUM-309", () => {
  it("reports accepted and failed days, with the first error", async () => {
    const error = new Error("Network down")
    const send = vi.fn(async ({ dateKey }: { dateKey: string }) => {
      if (dateKey === "2026-12-15") throw error
    })
    expect(await saveDays(DAYS, send)).toEqual({
      saved: ["2026-12-14", "2026-12-16"],
      failed: ["2026-12-15"],
      error,
    })
    expect(send).toHaveBeenCalledTimes(3)
  })

  it("commits only the saved days, so a retry sends the rest", () => {
    const reference = { "2026-12-14": 1, "2026-12-15": 2 }
    const sent = { "2026-12-14": 5, "2026-12-15": 6, "2026-12-16": 7 }
    const next = commitSavedDates(reference, sent, ["2026-12-14", "2026-12-16"])
    expect(next).toEqual({ "2026-12-14": 5, "2026-12-15": 2, "2026-12-16": 7 })
    const pending = Object.entries(sent).filter(([key, value]) => next[key as keyof typeof next] !== value)
    expect(pending.map(([key]) => key)).toEqual(["2026-12-15"])
  })
})
