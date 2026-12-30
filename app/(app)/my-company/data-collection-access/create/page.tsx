"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, LockOpen } from "lucide-react"
import { Button } from "@/components/custom/Button"
import { useAuth } from "@/lib/hooks/use-auth"
import { usePermission } from "@/lib/hooks/use-permission"
import { PermissionModule } from "@/lib/utils/permissions-new"
import { canViewCompanyScope } from "@/lib/utils/company-access"
import { DataCollectionAccessForm } from "../components/DataCollectionAccessForm"
import { useDataCollectionAccessForm } from "../hooks/useDataCollectionAccessForm"

const LIST_HREF = "/my-company/data-collection-access"

export default function CreateDataCollectionAccessPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { create } = usePermission()
  const form = useDataCollectionAccessForm()

  const canGrant = canViewCompanyScope(user) && create(PermissionModule.DATA_COLLECTION_ACCESS)
  useEffect(() => {
    if (user && !canGrant) router.replace(LIST_HREF)
  }, [user, canGrant, router])

  if (!canGrant) return null

  return (
    <div className="px-6 py-6">
      <div className="mx-auto max-w-[1200px]">
        <div className="mb-8 flex items-center gap-4">
          <Button variant="secondary" className="h-10 w-10 p-0" onClick={() => router.push(LIST_HREF)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="rounded-xl border border-[#037ECC]/20 bg-gradient-to-br from-[#037ECC]/10 to-[#079CFB]/10 p-3">
            <LockOpen className="h-8 w-8 text-[#037ECC]" />
          </div>
          <div>
            <h1 className="bg-gradient-to-r from-[#037ECC] to-[#079CFB] bg-clip-text text-2xl font-bold sm:text-3xl text-transparent">
              Unlock Data Collection
            </h1>
            <p className="mt-1 text-slate-600">
              Choose the provider, the client and the notes whose data collection can be edited, and for how long
            </p>
          </div>
        </div>

        <DataCollectionAccessForm form={form} onSaved={() => router.push(LIST_HREF)} onCancel={() => router.push(LIST_HREF)} />
      </div>
    </div>
  )
}
