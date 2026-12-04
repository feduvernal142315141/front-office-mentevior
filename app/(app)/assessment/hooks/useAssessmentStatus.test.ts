import { describe, expect, it } from "vitest"
import { deriveAssessmentStatusInfo } from "./useAssessmentStatus"

describe("deriveAssessmentStatusInfo", () => {
  it("allows a provider with block permission to edit, save and lock an Active assessment", () => {
    const status = deriveAssessmentStatusInfo("active", true, false)

    expect(status).toMatchObject({
      status: "active",
      isFormEditable: true,
      canSave: true,
      canLock: true,
    })
  })

  it("does not require an administrator role, only the block permission", () => {
    const withPermission = deriveAssessmentStatusInfo("active", true, false)
    const withoutPermission = deriveAssessmentStatusInfo("active", false, false)

    expect(withPermission.canLock).toBe(true)
    expect(withoutPermission.canLock).toBe(false)
    expect(withoutPermission.isFormEditable).toBe(true)
  })

  it("makes Lock permanent and read-only", () => {
    const status = deriveAssessmentStatusInfo("lock", true, false)

    expect(status).toMatchObject({
      status: "lock",
      isFormEditable: false,
      canSave: false,
      canLock: false,
    })
    expect(status.bannerDescription).toContain("cannot be modified or deleted")
  })

  it("disallows locking when the backend marks the assessment as non-editable", () => {
    expect(deriveAssessmentStatusInfo("active", true, true).canLock).toBe(false)
  })
})
