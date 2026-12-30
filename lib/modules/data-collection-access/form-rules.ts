import type { DataCollectionAccessExpiration } from "@/lib/types/data-collection-access.types"
import { QUICK_DURATION_OPTIONS } from "./access-window"

export type ExpirationMode = "duration" | "date"

export interface DataCollectionAccessFormValues {
  providerId: string
  clientId: string
  notesStartDate: string
  notesEndDate: string
  expirationMode: ExpirationMode
  /** Key of a QUICK_DURATION_OPTIONS entry */
  durationKey: string
  /** `yyyy-MM-dd` */
  expirationDate: string
}

export type DataCollectionAccessFormErrors = Partial<
  Record<"providerId" | "clientId" | "dateRange" | "expiration", string>
>

/** The expiration to send, or null while it is incomplete */
export function toExpiration(values: DataCollectionAccessFormValues): DataCollectionAccessExpiration | null {
  if (values.expirationMode === "date") {
    return values.expirationDate ? { kind: "date", expirationDate: values.expirationDate } : null
  }
  const option = QUICK_DURATION_OPTIONS.find((o) => o.key === values.durationKey)
  return option ? { kind: "duration", unit: option.unit, value: option.value } : null
}

/**
 * Same format rules backend applies (dates are `yyyy-MM-dd`, so they compare as text).
 * `today` is the user's local day; backend checks the past date in the company's time zone.
 */
export function validateDataCollectionAccessForm(
  values: DataCollectionAccessFormValues,
  today: string,
): DataCollectionAccessFormErrors {
  const errors: DataCollectionAccessFormErrors = {}
  if (!values.providerId) errors.providerId = "Select a provider"
  if (!values.clientId) errors.clientId = "Select a client"
  if (!values.notesStartDate || !values.notesEndDate) {
    errors.dateRange = "Select the notes date range"
  } else if (values.notesStartDate > values.notesEndDate) {
    errors.dateRange = "The start date must be on or before the end date"
  }
  if (values.expirationMode === "date") {
    if (!values.expirationDate) errors.expiration = "Select the expiration date"
    else if (values.expirationDate < today) errors.expiration = "The expiration date cannot be in the past"
  } else if (!toExpiration(values)) {
    errors.expiration = "Select how long the access lasts"
  }
  return errors
}
