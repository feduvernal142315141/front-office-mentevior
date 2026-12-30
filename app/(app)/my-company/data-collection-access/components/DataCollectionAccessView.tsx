"use client"

import { useRouter } from "next/navigation"
import { LockOpen, Plus } from "lucide-react"
import { Button } from "@/components/custom/Button"
import { useAuth } from "@/lib/hooks/use-auth"
import { usePermission } from "@/lib/hooks/use-permission"
import { PermissionModule } from "@/lib/utils/permissions-new"
import { canViewCompanyScope } from "@/lib/utils/company-access"
import { DataCollectionAccessTable } from "./DataCollectionAccessTable"

export function DataCollectionAccessView() {
  const router = useRouter()
  const { user } = useAuth()
  const { create, edit } = usePermission()
  // Backend only lets an Admin or Super Admin grant or revoke, on top of the module permission
  const isAdministrator = canViewCompanyScope(user)
  const canGrant = isAdministrator && create(PermissionModule.DATA_COLLECTION_ACCESS)
  const canRevoke = isAdministrator && edit(PermissionModule.DATA_COLLECTION_ACCESS)

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <div className="p-3 rounded-xl bg-gradient-to-br from-[#037ECC]/10 to-[#079CFB]/10 border border-[#037ECC]/20">
            <LockOpen className="h-8 w-8 text-[#037ECC]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-[#037ECC] to-[#079CFB] bg-clip-text text-transparent">
              Data Collection Access
            </h1>
            <p className="text-slate-600 mt-1">
              Temporarily unlock data collection on a provider&apos;s closed or locked session notes
            </p>
          </div>
          {canGrant && (
            <div className="ml-auto">
              <Button
                className="gap-2"
                onClick={() => router.push("/my-company/data-collection-access/create")}
              >
                <Plus className="h-4 w-4" />
                Unlock Data Collection
              </Button>
            </div>
          )}
        </div>

        <DataCollectionAccessTable canRevoke={canRevoke} />
      </div>
    </div>
  )
}
