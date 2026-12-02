import type { AssessmentStatus } from "@/lib/types/assessment.types"

export interface AssessmentStatusInfo {
  status: AssessmentStatus
  label: string
  isFormEditable: boolean
  canSave: boolean
  canLock: boolean
  bannerVariant: "success" | "danger"
  bannerMessage: string
  bannerDescription: string
}

/** Assessments have one permanent transition: Active -> Lock. */
export function deriveAssessmentStatusInfo(
  status: AssessmentStatus,
  canBlock: boolean,
  notCanEdit: boolean,
): AssessmentStatusInfo {
  if (status === "lock") {
    return {
      status: "lock",
      label: "Locked",
      isFormEditable: false,
      canSave: false,
      canLock: false,
      bannerVariant: "danger",
      bannerMessage: "This assessment is permanently locked",
      bannerDescription: "Its information is protected and cannot be modified or deleted",
    }
  }

  return {
    status: "active",
    label: "Active",
    isFormEditable: !notCanEdit,
    canSave: !notCanEdit,
    canLock: canBlock && !notCanEdit,
    bannerVariant: "success",
    bannerMessage: "Editing is enabled",
    bannerDescription: canBlock
      ? "You can edit this assessment or permanently lock it"
      : "You can edit and save this assessment",
  }
}

export const ASSESSMENT_STATUS_BADGE: Record<
  AssessmentStatus,
  { label: string; className: string }
> = {
  active: {
    label: "Active",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  lock: {
    label: "Locked",
    className: "bg-red-50 text-red-700 border-red-200",
  },
}
