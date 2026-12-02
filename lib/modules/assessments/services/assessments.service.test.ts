import { describe, expect, it } from "vitest"
import { parseAssessmentStatus } from "./assessments.service"

describe("parseAssessmentStatus", () => {
  it.each(["Active", "ACTIVE", "active"])("normalizes %s to active", (status) => {
    expect(parseAssessmentStatus(status)).toBe("active")
  })

  it.each(["Lock", "LOCK", "lock"])("normalizes %s to lock", (status) => {
    expect(parseAssessmentStatus(status)).toBe("lock")
  })

  it.each(["Read", "Close", null, undefined, "unexpected"])(
    "does not expose the legacy status %s in the UI",
    (status) => {
      expect(parseAssessmentStatus(status)).toBe("active")
    },
  )
})
