import { beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("@/lib/services/baseService", () => ({ serviceGet: vi.fn(), servicePost: vi.fn(), servicePatch: vi.fn() }))
import { serviceGet, servicePost } from "@/lib/services/baseService"
import { createDataCollectionAccess, getDataCollectionAccesses, previewDataCollectionAccess } from "./data-collection-access.service"
import type { DataCollectionAccessRequest, DataCollectionAccessStatus } from "@/lib/types/data-collection-access.types"

const base: DataCollectionAccessRequest = { providerId: "provider-a", clientId: "client-a", notesStartDate: "2026-12-01", notesEndDate: "2026-12-15", expiration: null }

function calledQuery(): URLSearchParams {
  const url = vi.mocked(serviceGet).mock.calls[0][0] as string
  return new URLSearchParams(url.split("?")[1])
}

describe("data collection access API", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(serviceGet).mockResolvedValue({ status: 200, data: { entities: [], notes: [], notesCount: 0 } } as never)
  })

  it.each<[DataCollectionAccessStatus, string]>([["Active", "ACTIVE"], ["Expired", "EXPIRED"], ["Revoked", "REVOKED"]])(
    "sends status %s as %s in the list query",
    async (status, expected) => {
      await getDataCollectionAccesses({ filters: { status }, page: 1, pageSize: 10 })
      expect(calledQuery().get("status")).toBe(expected)
    },
  )
  it("omits status when there is no status filter", async () => {
    await getDataCollectionAccesses({ filters: { status: "" }, page: 1, pageSize: 10 })
    expect(calledQuery().has("status")).toBe(false)
  })
  it("sends Days as DAYS in the preview query", async () => {
    await previewDataCollectionAccess({ ...base, expiration: { kind: "duration", unit: "Days", value: 7 } })
    expect(calledQuery().get("durationUnit")).toBe("DAYS")
    expect(calledQuery().get("durationValue")).toBe("7")
  })
  it("sends Months as MONTHS in the preview query", async () => {
    await previewDataCollectionAccess({ ...base, expiration: { kind: "duration", unit: "Months", value: 2 } })
    expect(calledQuery().get("durationUnit")).toBe("MONTHS")
  })
  it("omits durationUnit in the preview when an exact date is chosen", async () => {
    await previewDataCollectionAccess({ ...base, expiration: { kind: "date", expirationDate: "2027-01-10" } })
    expect(calledQuery().has("durationUnit")).toBe(false)
    expect(calledQuery().get("expirationDate")).toBe("2027-01-10")
  })
  it("keeps Days in the POST body", async () => {
    vi.mocked(servicePost).mockResolvedValue({ status: 201, data: "access-a" } as never)
    expect(await createDataCollectionAccess({ ...base, expiration: { kind: "duration", unit: "Days", value: 7 } })).toBe("access-a")
    expect(servicePost).toHaveBeenCalledWith("/data-collection-access", expect.objectContaining({ durationUnit: "Days", durationValue: 7 }))
  })
})
