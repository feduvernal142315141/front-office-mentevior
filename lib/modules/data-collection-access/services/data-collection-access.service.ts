import { serviceGet, servicePatch, servicePost } from "@/lib/services/baseService"
import { getApiErrorMessage } from "@/lib/utils/api-error-message"
import { buildFilters, type FilterRule } from "@/lib/utils/query-filters"
import type { PaginatedResponse } from "@/lib/types/response.types"
import type {
  DataCollectionAccess,
  DataCollectionAccessClientOption,
  DataCollectionAccessListFilters,
  DataCollectionAccessPreview,
  DataCollectionAccessPreviewNote,
  DataCollectionAccessRequest,
  DataCollectionAccessStatus,
} from "@/lib/types/data-collection-access.types"

const BASE_URL = "/data-collection-access"
const STATUSES: DataCollectionAccessStatus[] = ["Active", "Expired", "Revoked"]

function str(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value)
}

function strOrNull(value: unknown): string | null {
  const text = str(value).trim()
  return text ? text : null
}

/** `yyyy-MM-dd` even if backend sends a date-time */
function dateOnly(value: unknown): string {
  return str(value).slice(0, 10)
}

function parseStatus(value: unknown): DataCollectionAccessStatus {
  const raw = str(value).toLowerCase()
  return STATUSES.find((s) => s.toLowerCase() === raw) ?? "Expired"
}

function parseAccess(e: Record<string, unknown>): DataCollectionAccess {
  return {
    id: str(e.id),
    providerId: str(e.providerId),
    providerName: str(e.providerName),
    clientId: str(e.clientId),
    clientName: str(e.clientName),
    notesStartDate: dateOnly(e.notesStartDate),
    notesEndDate: dateOnly(e.notesEndDate),
    notesCount: typeof e.notesCount === "number" ? e.notesCount : 0,
    grantedById: str(e.grantedById),
    grantedByName: str(e.grantedByName),
    grantedAt: str(e.grantedAt),
    expiresAt: str(e.expiresAt),
    revokedAt: strOrNull(e.revokedAt),
    revokedByName: strOrNull(e.revokedByName),
    status: parseStatus(e.status),
  }
}

function parsePreviewNote(n: Record<string, unknown>): DataCollectionAccessPreviewNote {
  return {
    appointmentId: str(n.appointmentId),
    appointmentNoteId: str(n.appointmentNoteId),
    date: dateOnly(n.date),
    timeInit: str(n.timeInit),
    timeEnd: str(n.timeEnd),
    billingCode: str(n.billingCode),
    noteType: str(n.noteType),
    noteStatus: str(n.noteStatus),
  }
}

/** The filters backend accepts: `providerId` and `clientId`, both EQ */
export function buildDataCollectionAccessFilters(filters: DataCollectionAccessListFilters): string[] {
  const rules: FilterRule[] = []
  if (filters.providerId) rules.push({ field: "providerId", operator: "EQ", value: filters.providerId, type: "uuid" })
  if (filters.clientId) rules.push({ field: "clientId", operator: "EQ", value: filters.clientId, type: "uuid" })
  return buildFilters(rules)
}

/** Query string shared by preview and the POST body fields */
function requestFields(request: DataCollectionAccessRequest): Record<string, string | number> {
  const fields: Record<string, string | number> = {
    providerId: request.providerId,
    clientId: request.clientId,
    notesStartDate: request.notesStartDate,
    notesEndDate: request.notesEndDate,
  }
  const expiration = request.expiration
  if (expiration?.kind === "duration") {
    fields.durationUnit = expiration.unit
    fields.durationValue = expiration.value
  } else if (expiration?.kind === "date") {
    fields.expirationDate = expiration.expirationDate
  }
  return fields
}

/**
 * GET /data-collection-access — newest first when no order is sent.
 */
export async function getDataCollectionAccesses(params: {
  filters: DataCollectionAccessListFilters
  page: number
  pageSize: number
}): Promise<PaginatedResponse<DataCollectionAccess>> {
  const qs = new URLSearchParams()
  for (const f of buildDataCollectionAccessFilters(params.filters)) qs.append("filters", f)
  // The GET query only accepts ACTIVE | EXPIRED | REVOKED
  if (params.filters.status) qs.set("status", params.filters.status.toUpperCase())
  qs.set("page", String(params.page))
  qs.set("pageSize", String(params.pageSize))

  const response = await serviceGet<unknown>(`${BASE_URL}?${qs.toString()}`)
  if (response.status !== 200 || !response.data) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to fetch data collection access"))
  }

  const raw = response.data as Record<string, unknown>
  const entities = (Array.isArray(raw.entities) ? raw.entities : []) as Record<string, unknown>[]
  const pagination = (raw.pagination ?? { page: params.page, pageSize: params.pageSize, total: entities.length }) as
    PaginatedResponse<DataCollectionAccess>["pagination"]

  return { entities: entities.map(parseAccess), pagination }
}

/**
 * GET /data-collection-access/providers/{providerId}/clients — clients assigned to the provider.
 */
export async function getDataCollectionAccessClients(providerId: string): Promise<DataCollectionAccessClientOption[]> {
  const response = await serviceGet<unknown>(`${BASE_URL}/providers/${encodeURIComponent(providerId)}/clients`)
  if (response.status !== 200) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to fetch the provider's clients"))
  }
  const list = Array.isArray(response.data) ? (response.data as Record<string, unknown>[]) : []
  return list
    .map((c) => ({
      id: str(c.id),
      fullName: [str(c.firstName), str(c.lastName)].filter((p) => p.trim()).join(" ").trim(),
    }))
    .filter((c) => c.id)
}

/**
 * GET /data-collection-access/preview — the notes the access would cover and, when an
 * expiration is sent, the exact expiry. Saves nothing.
 */
export async function previewDataCollectionAccess(
  request: DataCollectionAccessRequest,
): Promise<DataCollectionAccessPreview> {
  const qs = new URLSearchParams()
  const fields = requestFields(request)
  // The GET query only accepts DAYS | MONTHS; the POST body keeps Days | Months
  if (typeof fields.durationUnit === "string") fields.durationUnit = fields.durationUnit.toUpperCase()
  for (const [key, value] of Object.entries(fields)) qs.set(key, String(value))

  const response = await serviceGet<unknown>(`${BASE_URL}/preview?${qs.toString()}`)
  if (response.status !== 200 || !response.data) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to load the notes in that range"))
  }

  const raw = response.data as Record<string, unknown>
  const notes = (Array.isArray(raw.notes) ? raw.notes : []) as Record<string, unknown>[]
  return {
    notesCount: typeof raw.notesCount === "number" ? raw.notesCount : notes.length,
    expiresAt: strOrNull(raw.expiresAt),
    notes: notes.map(parsePreviewNote),
  }
}

/**
 * POST /data-collection-access — returns the new access id.
 */
export async function createDataCollectionAccess(request: DataCollectionAccessRequest): Promise<string> {
  const response = await servicePost<Record<string, string | number>, unknown>(BASE_URL, requestFields(request))
  if (response?.status !== 200 && response?.status !== 201) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to unlock data collection"))
  }
  return typeof response.data === "string" ? response.data : ""
}

/**
 * PATCH /data-collection-access/{id}/revoke — ends the access now; it stays in the list as Revoked.
 */
export async function revokeDataCollectionAccess(id: string): Promise<void> {
  const response = await servicePatch<Record<string, never>, unknown>(
    `${BASE_URL}/${encodeURIComponent(id)}/revoke`,
    {},
  )
  if (response?.status !== 200 && response?.status !== 204) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to revoke data collection access"))
  }
}
