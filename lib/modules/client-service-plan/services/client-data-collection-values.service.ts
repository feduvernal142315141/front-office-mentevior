import { serviceDelete, serviceGet, servicePut } from "@/lib/services/baseService"
import { getApiErrorMessage } from "@/lib/utils/api-error-message"
import type {
  UpsertClientDataCollectionDto,
  ClientDataCollectionQuery,
  ClientDataCollectionRecord,
  ClientDataCollectionByItemGroup,
} from "@/lib/types/client-data-collection.types"

/** A failed data collection write; keeps the HTTP status so callers can tell a 422 apart. */
export class ClientDataCollectionRequestError extends Error {
  readonly status: number | null

  constructor(message: string, status: number | null) {
    super(message)
    this.name = "ClientDataCollectionRequestError"
    this.status = status
  }
}

/** Query string of a data collection request: an assessment's collections, or a date range */
function collectionParams(range: { startDate?: string; endDate?: string; assessmentId?: string }): URLSearchParams {
  const params = new URLSearchParams()
  if (range.assessmentId) {
    params.set("assessmentId", range.assessmentId)
    return params
  }
  params.set("startDate", range.startDate ?? "")
  params.set("endDate", range.endDate ?? "")
  return params
}

/**
 * GET /client-data-collection
 * Data collection records of an item within a date range, or — with `assessmentId` — the
 * collections the Assessment / Reassessment PDF uses.
 */
export async function getClientDataCollectionValues(
  query: ClientDataCollectionQuery,
): Promise<ClientDataCollectionRecord[]> {
  const params = collectionParams(query)
  params.set("clientServicePlanCategoryItemId", query.clientServicePlanCategoryItemId)

  const response = await serviceGet<unknown>(`/client-data-collection?${params.toString()}`)

  if (!response || (response.status !== 200 && response.status !== 204)) {
    throw new Error(getApiErrorMessage(response?.data, "Failed to fetch data collection values"))
  }

  if (response.status === 204 || !response.data) return []

  return normalizeRecords(response.data)
}

/**
 * GET /client-data-collection/by-category-id/{categoryId}?startDate&endDate | ?assessmentId
 *
 * Todas las data collections de los items no eliminados de la categoría en el
 * rango. Un item sin datos en el rango llega con `dataCollection: []`. Con
 * `assessmentId` devuelve las collections que usa el PDF de esa evaluación.
 */
export async function getClientDataCollectionValuesByCategory(
  categoryId: string,
  startDate: string,
  endDate: string,
  assessmentId?: string,
): Promise<ClientDataCollectionByItemGroup[]> {
  const params = collectionParams({ startDate, endDate, assessmentId })
  const response = await serviceGet<unknown>(
    `/client-data-collection/by-category-id/${encodeURIComponent(categoryId)}?${params.toString()}`,
  )

  if (!response || (response.status !== 200 && response.status !== 204)) {
    throw new Error(
      getApiErrorMessage(response?.data, "Failed to fetch data collection values by category"),
    )
  }

  if (response.status === 204 || !response.data) return []

  return normalizeByCategoryGroups(response.data)
}

/**
 * PUT /client-data-collection
 * Upsert a single data collection value for an item + appointment.
 * Returns the record UUID.
 */
export async function upsertClientDataCollectionValue(
  dto: UpsertClientDataCollectionDto,
): Promise<string> {
  const response = await servicePut<UpsertClientDataCollectionDto, unknown>(
    "/client-data-collection",
    dto,
  )

  if (!response || (response.status !== 200 && response.status !== 201 && response.status !== 204)) {
    throw new ClientDataCollectionRequestError(
      getApiErrorMessage(response?.data, "Failed to save data collection value"),
      response?.status ?? null,
    )
  }

  const data = response.data as unknown
  if (typeof data === "string") return data
  if (data && typeof data === "object" && "data" in data) {
    const inner = (data as { data?: unknown }).data
    if (typeof inner === "string") return inner
  }

  return ""
}

/**
 * DELETE /client-data-collection/{id}
 * Removes one recorded day (soft delete). Backend audits it and re-evaluates mastery in the same
 * transaction; a closed objective that no longer meets the criteria gets needsReview, it is not
 * reopened. Saving `value: 0` instead would record a zero, not remove the day.
 */
export async function deleteClientDataCollectionValue(recordId: string): Promise<void> {
  const response = await serviceDelete<unknown>(`/client-data-collection/${encodeURIComponent(recordId)}`)
  if (!response || (response.status !== 200 && response.status !== 204)) {
    throw new ClientDataCollectionRequestError(
      getApiErrorMessage(response?.data, "Failed to clear the day"),
      response?.status ?? null,
    )
  }
}

// --- Helpers ---

function normalizeByCategoryGroups(data: unknown): ClientDataCollectionByItemGroup[] {
  const arr = extractArray(data)
  return arr
    .map((entry): ClientDataCollectionByItemGroup | null => {
      if (!entry || typeof entry !== "object") return null
      const raw = entry as Record<string, unknown>
      const itemId = asString(raw.clientServicePlanCategoryItemId)
      if (!itemId) return null
      // El contrato no repite el itemId en cada registro hijo: lo inyectamos.
      const records = normalizeRecords(raw.dataCollection, itemId)
      return { clientServicePlanCategoryItemId: itemId, dataCollection: records }
    })
    .filter((g): g is ClientDataCollectionByItemGroup => g !== null)
}

function normalizeRecords(
  data: unknown,
  forcedItemId?: string,
): ClientDataCollectionRecord[] {
  const arr = extractArray(data)
  return arr
    .map((item): ClientDataCollectionRecord | null => {
      if (!item || typeof item !== "object") return null
      const rec = item as Record<string, unknown>
      const id = asString(rec.id)
      const date = asString(rec.date)
      if (!id || !date) return null
      return {
        id,
        appointmentId: asString(rec.appointmentId),
        clientServicePlanCategoryItemId:
          forcedItemId || asString(rec.clientServicePlanCategoryItemId),
        value: typeof rec.value === "number" ? rec.value : Number(rec.value) || 0,
        date,
        appointmentStatusId: asString(rec.appointmentStatusId) || undefined,
        appointmentStatusName: asString(rec.appointmentStatusName) || undefined,
        environmentalChange:
          typeof rec.environmentalChange === "string" ? rec.environmentalChange : null,
        providerName: asString(rec.providerName) || undefined,
      }
    })
    .filter((r): r is ClientDataCollectionRecord => r !== null)
}

function extractArray(data: unknown): unknown[] {
  if (Array.isArray(data)) return data
  if (data && typeof data === "object") {
    const wrapped = data as { entities?: unknown; data?: unknown }
    if (Array.isArray(wrapped.entities)) return wrapped.entities
    if (Array.isArray(wrapped.data)) return wrapped.data
  }
  return []
}

function asString(value: unknown): string {
  if (typeof value === "string") return value
  if (typeof value === "number") return String(value)
  return ""
}
