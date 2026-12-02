import { serviceDelete, serviceGet, servicePost, servicePut } from "@/lib/services/baseService"
import type {
  PriorAuthorization,
  CreatePriorAuthorizationDto,
  UpdatePriorAuthorizationDto,
} from "@/lib/types/prior-authorization.types"
import { parseProgressOrNull, parseProgressOrZero } from "@/lib/utils/progress"
import type { MutationResult, UpdateMutationResult } from "@/lib/types/response.types"
import { calculatePAStatus } from "@/lib/utils/prior-auth-utils"
import { formatBillingCodeDisplay } from "@/lib/utils/billing-code-display"

function normalizeDate(isoDate: string | undefined | null): string {
  if (!isoDate) return ""
  return isoDate.split("T")[0]
}

function normalizeBillingCodeLabel({
  type,
  code,
  modifier,
}: {
  type?: string
  code: string
  modifier?: string
}): string {
  return formatBillingCodeDisplay({ type, code, modifier })
}

function normalizePA(raw: Record<string, unknown>): PriorAuthorization {
  return {
    id: raw.id as string,
    active: raw.active as boolean | undefined,
    clientId: (raw.clientId as string) ?? "",
    authNumber: (raw.authNumber as string) ?? "",
    insuranceId: (raw.insuranceId as string) ?? "",
    insuranceName: (raw.insuranceName as string) ?? "",
    memberInsuranceId: (raw.memberInsuranceId as string) ?? "",
    primaryDiagnosisId: (raw.primaryDiagnosisId as string) ?? null,
    primaryDiagnosisCode: (raw.primaryDiagnosisCode as string) ?? null,
    startDate: normalizeDate(raw.startDate as string),
    endDate: normalizeDate(raw.endDate as string),
    durationInterval: (raw.durationInterval as PriorAuthorization["durationInterval"]) ?? "WEEKS",
    requestDate: normalizeDate(raw.requestDate as string) || null,
    responseDate: normalizeDate(raw.responseDate as string) || null,
    comments: (raw.comments as string) ?? null,
    attachment: (raw.attachment as string) ?? null,
    attachmentName: (raw.attachmentName as string) ?? null,
    attachmentDownload: (raw.attachmentDownload as string) ?? null,
    status: calculatePAStatus(
      normalizeDate(raw.startDate as string),
      normalizeDate(raw.endDate as string)
    ),
    billingCodes: (() => {
      const rawBCs = (raw.authorizationBillingCodes ?? raw.billingCodes) as Record<string, unknown>[] | undefined
      if (!Array.isArray(rawBCs)) return []
      return rawBCs.map((bc) => {
        const type =
          ((bc.billingCodeType as string) ??
            (bc.billingCodeTypeCode as string) ??
            (bc.billingCodeTypeName as string) ??
            "")
        const code = (bc.billingCodeCode as string) ?? ""
        const modifier = (bc.billingCodeModifier as string) ?? ""
        const label = normalizeBillingCodeLabel({
          type,
          code,
          modifier,
        })
        const fallbackLabel = (bc.billingCodeLabel as string) ?? ""
        return {
          id: bc.id as string,
          billingCodeId: (bc.billingCodeId as string) ?? "",
          billingCodeLabel: label || fallbackLabel,
          approvedUnits: (bc.approvedUnits as number) ?? 0,
          usedUnits: (bc.usedUnits as number) ?? 0,
          remainingUnits:
            ((bc.approvedUnits as number) ?? 0) - ((bc.usedUnits as number) ?? 0),
          unitsInterval: (bc.unitsInterval as "UNIT" | "EVENT") ?? "UNIT",
          maxUnitsPerDay: (bc.maxUnitsPerDay as number) ?? null,
          maxUnitsPerWeek: (bc.maxUnitsPerWeek as number) ?? null,
          maxUnitsPerMonth: (bc.maxUnitsPerMonth as number) ?? null,
          maxCountPerDay: (bc.maxCountPerDay as number) ?? null,
          maxCountPerWeek: (bc.maxCountPerWeek as number) ?? null,
          maxCountPerMonth: (bc.maxCountPerMonth as number) ?? null,
        }
      })
    })(),
    createdAt: (raw.createdAt as string) ?? "",
    updatedAt: (raw.updatedAt as string) ?? "",
  }
}

export async function getPriorAuthorizationById(
  paId: string
): Promise<PriorAuthorization> {
  const response = await serviceGet<Record<string, unknown>>(
    `/prior-authorizations/${paId}`
  )

  if (response.status !== 200 || !response.data) {
    throw new Error(
      (response.data as { message?: string })?.message || "Failed to fetch prior authorization"
    )
  }

  return normalizePA(response.data as Record<string, unknown>)
}

export async function getPriorAuthorizationsByClientId(
  clientId: string
): Promise<PriorAuthorization[]> {
  const response = await serviceGet<PriorAuthorization[]>(
    `/prior-authorizations/by-client-id/${clientId}`
  )

  if (response.status === 404) return []

  if (response.status !== 200 || !response.data) {
    throw new Error(response.data?.message || "Failed to fetch prior authorizations")
  }

  const data = response.data as unknown
  const raw: Record<string, unknown>[] = Array.isArray(data)
    ? data
    : Array.isArray((data as { entities?: unknown[] }).entities)
      ? (data as { entities: Record<string, unknown>[] }).entities
      : []

  return raw.map(normalizePA)
}

export async function createPriorAuthorization(
  data: CreatePriorAuthorizationDto
): Promise<MutationResult> {
  const response = await servicePost<CreatePriorAuthorizationDto, unknown>(
    "/prior-authorizations",
    data
  )

  if (response.status !== 200 && response.status !== 201) {
    throw new Error(
      (response.data as unknown as { message?: string })?.message || "Failed to create prior authorization"
    )
  }

  const payload = normalizeMutationPayload(response.data)
  return {
    ...payload,
    progress: parseProgressOrZero(payload.progress ?? response.data),
  }
}

export async function updatePriorAuthorization(
  data: UpdatePriorAuthorizationDto
): Promise<UpdateMutationResult> {
  const response = await servicePut<UpdatePriorAuthorizationDto, unknown>(
    "/prior-authorizations",
    data
  )

  if (response.status !== 200 && response.status !== 201) {
    throw new Error(
      (response.data as unknown as { message?: string })?.message || "Failed to update prior authorization"
    )
  }

  const payload = normalizeMutationPayload(response.data)
  return {
    ...payload,
    progress: parseProgressOrNull(payload.progress ?? response.data),
  }
}

function normalizeMutationPayload(payload: unknown): Omit<MutationResult, "progress"> & {
  progress?: unknown
} {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return {}

  const raw = payload as Record<string, unknown>
  return {
    progress: raw.progress,
    priorAuthorizationId:
      typeof raw.priorAuthorizationId === "string" ? raw.priorAuthorizationId : undefined,
    assessmentPendingLock: raw.assessmentPendingLock === true,
    assessmentId: typeof raw.assessmentId === "string" ? raw.assessmentId : null,
    assessmentType: typeof raw.assessmentType === "string" ? raw.assessmentType : null,
  }
}

export async function deletePriorAuthorization(paId: string): Promise<number> {
  const response = await serviceDelete<number>(`/prior-authorizations/${paId}`)

  if (response.status !== 200 && response.status !== 201 && response.status !== 204) {
    throw new Error(
      (response.data as { message?: string })?.message || "Failed to delete prior authorization"
    )
  }

  return parseProgressOrZero(response.data)
}
