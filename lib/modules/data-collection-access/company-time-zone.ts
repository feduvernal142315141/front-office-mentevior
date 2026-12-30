import { serviceGetSilent } from "@/lib/services/baseService"

/** Whether Intl can format in this zone (an IANA name such as "America/New_York") */
export function isSupportedTimeZone(value: string): boolean {
  // Intl also takes fixed offsets ("+05:00"), which are not IANA names
  if (/^[+-]/.test(value)) return false
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value })
    return true
  } catch {
    return false
  }
}

/** `timeZone` of GET /company/by-auth-token, at the top level or wrapped in `data` */
export function extractCompanyTimeZone(body: unknown): string | null {
  if (!body || typeof body !== "object") return null
  const { timeZone, data } = body as { timeZone?: unknown; data?: unknown }
  if (typeof timeZone === "string" && timeZone.trim()) {
    return isSupportedTimeZone(timeZone.trim()) ? timeZone.trim() : null
  }
  return data ? extractCompanyTimeZone(data) : null
}

/** The company's time zone; null when backend doesn't send a usable one. Never the browser's. */
export async function getCompanyTimeZone(): Promise<string | null> {
  const response = await serviceGetSilent<unknown>("/company/by-auth-token")
  const timeZone = response?.status === 200 ? extractCompanyTimeZone(response.data) : null
  if (!timeZone) console.warn("Company time zone not available: Data Collection Access times are shown in UTC")
  return timeZone
}
