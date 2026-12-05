import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/services/baseService", () => ({
  serviceDelete: vi.fn(),
  serviceGet: vi.fn(),
  servicePatch: vi.fn(),
  servicePut: vi.fn(),
}))

import {
  needsReviewMessage,
  objectiveClosedByHint,
  objectivesNeedingReview,
  parseObjectiveClosedBy,
} from "./objectives"
import {
  normalizeObjectives,
  toApiObjectives,
} from "@/lib/modules/client-service-plan/services/client-data-collection.service"

describe("closedBy and needsReview from backend", () => {
  it("closedBy null or unknown is never read as manual", () => {
    expect(parseObjectiveClosedBy("AUTO")).toBe("AUTO")
    expect(parseObjectiveClosedBy("MANUAL")).toBe("MANUAL")
    expect(parseObjectiveClosedBy(null)).toBeNull()
    expect(parseObjectiveClosedBy("auto")).toBeNull()
    expect(objectiveClosedByHint(null)).toBeUndefined()
    expect(objectiveClosedByHint("AUTO")).toBe("Closed automatically when the mastery criteria were met")
  })

  it("names the closed objectives a clinician has to review, without reopening them", () => {
    const objectives = [
      { name: "STO#1: reduce", status: "Mastered", needsReview: true },
      { name: "STO#2: reduce", status: "In Progress", needsReview: false },
      { name: "STO#3: reduce", status: "Not Started" },
    ]
    const flagged = objectivesNeedingReview(objectives)
    expect(flagged.map((o) => o.name)).toEqual(["STO#1: reduce"])
    expect(flagged[0].status).toBe("Mastered")
    expect(needsReviewMessage(flagged)).toBe(
      "STO#1 needs review: the data changed after it was closed and may no longer meet the criteria. It stays closed until a clinician reviews it.",
    )
    expect(needsReviewMessage([])).toBeNull()
  })

  it("reads both fields from the objective and never sends them back", () => {
    const [read] = normalizeObjectives([
      { id: "o1", name: "STO#1", startDate: "2026-11-01", closedBy: "AUTO", needsReview: true },
    ])
    expect(read.closedBy).toBe("AUTO")
    expect(read.needsReview).toBe(true)

    const [missing] = normalizeObjectives([{ id: "o2", name: "STO#2" }])
    expect(missing.closedBy).toBeNull()
    expect(missing.needsReview).toBe(false)

    const [sent] = toApiObjectives([read])
    expect(sent).not.toHaveProperty("closedBy")
    expect(sent).not.toHaveProperty("needsReview")
  })
})
