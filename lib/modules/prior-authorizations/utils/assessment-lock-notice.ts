import type { ConfirmOptions } from "@/lib/types/alert.types"
import type { MutationResult, UpdateMutationResult } from "@/lib/types/response.types"

type PriorAuthorizationMutationResult = MutationResult | UpdateMutationResult

export function buildAssessmentLockNotice(
  result: PriorAuthorizationMutationResult,
  navigate: (path: string) => void,
): ConfirmOptions | null {
  if (!result.assessmentPendingLock || !result.assessmentId) return null

  const documentName = result.assessmentType === "Re-Assessment"
    ? "Re-Assessment"
    : "Assessment"

  return {
    title: "Assessment pending lock",
    description:
      `The Prior Authorization has been approved successfully. To ensure data integrity, you must lock the ${documentName} associated with this PA.` +
      "\n\nImportant warning\nIf the Assessment is not locked, any changes made to the client's profile could automatically update the Assessment and its PDF, modifying previously approved information.",
    descriptionEmphasis: "Important warning",
    confirmText: "Go to Assessment",
    hideCancel: true,
    onConfirm: () => navigate("/assessment"),
  }
}
