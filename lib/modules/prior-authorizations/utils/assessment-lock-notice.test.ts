import { describe, expect, it, vi } from "vitest"
import { buildAssessmentLockNotice } from "./assessment-lock-notice"

describe("buildAssessmentLockNotice", () => {
  it("does not show a notice when the PA has no associated Active assessment", () => {
    const navigate = vi.fn()

    expect(buildAssessmentLockNotice({ progress: 100, assessmentPendingLock: false }, navigate))
      .toBeNull()
    expect(navigate).not.toHaveBeenCalled()
  })

  it("builds the Assessment validation and navigates to the assessment list", async () => {
    const navigate = vi.fn()
    const notice = buildAssessmentLockNotice({
      progress: 100,
      assessmentPendingLock: true,
      assessmentId: "assessment-123",
      assessmentType: "Initial Assessment",
    }, navigate)

    expect(notice).toMatchObject({
      title: "Assessment pending lock",
      confirmText: "Go to Assessment",
      hideCancel: true,
    })
    expect(notice?.description).toContain("Prior Authorization has been approved successfully")
    expect(notice?.description).toContain("must lock the Assessment associated with this PA")

    await notice?.onConfirm()
    expect(navigate).toHaveBeenCalledWith("/assessment")
  })

  it("uses the Re-Assessment wording and navigates to the assessment list", async () => {
    const navigate = vi.fn()
    const notice = buildAssessmentLockNotice({
      progress: null,
      assessmentPendingLock: true,
      assessmentId: "reassessment-456",
      assessmentType: "Re-Assessment",
    }, navigate)

    expect(notice?.confirmText).toBe("Go to Assessment")
    expect(notice?.hideCancel).toBe(true)
    expect(notice?.description).toContain("must lock the Re-Assessment associated with this PA")

    await notice?.onConfirm()
    expect(navigate).toHaveBeenCalledWith("/assessment")
  })
})
