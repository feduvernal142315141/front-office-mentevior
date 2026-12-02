import type { ConfirmOptions } from "@/lib/types/alert.types"
import type { MutationResult, UpdateMutationResult } from "@/lib/types/response.types"

type PriorAuthorizationMutationResult = MutationResult | UpdateMutationResult

export function buildAssessmentLockNotice(
  result: PriorAuthorizationMutationResult,
  navigate: (path: string) => void,
): ConfirmOptions | null {
  if (!result.assessmentPendingLock || !result.assessmentId) return null

  const assessmentId = result.assessmentId
  const documentName = result.assessmentType === "Re-Assessment"
    ? "Re-Assessment"
    : "Assessment"

  return {
    title: "Assessment pending lock",
    description:
      `The Prior Authorization has been approved successfully. To ensure data integrity, you must lock the ${documentName} associated with this PA.`,
    confirmText: `Go to ${documentName}`,
    cancelText: "Later",
    onConfirm: () => navigate(`/assessment/${assessmentId}/edit`),
  }
}
