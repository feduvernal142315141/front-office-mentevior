export const ASSESSMENT_LOCK_CONFIRMATION = {
  title: "Lock Assessment",
  description: "This action is permanent. The assessment will be locked and cannot be edited, deleted, or unlocked.",
  confirmText: "Lock",
  cancelText: "Cancel",
}

export const ASSESSMENT_LOCK_SIGNATURE_ERROR = "Provider and parent/guardian signatures are required before locking"

export function hasAssessmentLockSignatures(data: {
  providerSignatureImage?: string | null
  clientCaregiverId?: string | null
  caregiverSignatureImage?: string | null
  caregiverSignatureChecked?: boolean
}): boolean {
  return Boolean(data.providerSignatureImage && data.clientCaregiverId
    && (data.caregiverSignatureImage || data.caregiverSignatureChecked))
}
