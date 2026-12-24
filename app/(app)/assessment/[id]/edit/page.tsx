"use client"

import { use, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, ClipboardCheck } from "lucide-react"
import { Button } from "@/components/custom/Button"
import { AssessmentForm } from "../../components/AssessmentForm"
import { useRequirePermission } from "@/lib/hooks/use-require-permission"
import { useUnsavedChangesGuard } from "@/lib/contexts/unsaved-changes-context"
import { PermissionAction, PermissionModule } from "@/lib/utils/permissions-new"
import type { AssessmentType } from "@/lib/types/assessment.types"

export default function EditAssessmentPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = use(params)
  const [assessmentType, setAssessmentType] = useState<AssessmentType | null>(null)
  const router = useRouter()
  const { guard } = useUnsavedChangesGuard()
  const canEdit = useRequirePermission(PermissionModule.ASSESSMENT, PermissionAction.EDIT)

  if (!canEdit) {
    return null
  }

  return (
    <div className="px-6 py-6">
      <div className="max-w-[1400px] mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="secondary"
            className="h-10 w-10 p-0"
            onClick={() => guard(() => router.push("/assessment"))}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="p-3 rounded-xl bg-gradient-to-br from-[#037ECC]/10 to-[#079CFB]/10 border border-[#037ECC]/20">
            <ClipboardCheck className="h-8 w-8 text-[#037ECC]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-[#037ECC] to-[#079CFB] bg-clip-text text-transparent">
              {assessmentType ? `Edit ${assessmentType === "RE_ASSESSMENT" ? "Reassessment" : "Assessment"}` : "Edit"}
            </h1>
            <p className="text-slate-600 mt-1">
              {assessmentType
                ? `Update the client's ${assessmentType === "RE_ASSESSMENT" ? "reassessment" : "assessment"} information`
                : "Update the client's information"}
            </p>
          </div>
        </div>

        <AssessmentForm assessmentId={id} onEditedAssessmentTypeChange={setAssessmentType} />
      </div>
    </div>
  )
}
