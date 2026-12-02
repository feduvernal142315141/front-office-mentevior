import { beforeEach, describe, expect, it, vi } from "vitest"
import { servicePost, servicePut } from "@/lib/services/baseService"
import type {
  CreatePriorAuthorizationDto,
  UpdatePriorAuthorizationDto,
} from "@/lib/types/prior-authorization.types"
import {
  createPriorAuthorization,
  updatePriorAuthorization,
} from "./prior-authorizations-api.service"

vi.mock("@/lib/services/baseService", () => ({
  serviceDelete: vi.fn(),
  serviceGet: vi.fn(),
  servicePost: vi.fn(),
  servicePut: vi.fn(),
}))

describe("Prior Authorization mutation responses", () => {
  beforeEach(() => vi.clearAllMocks())

  it("preserves the Assessment lock notice returned after creating a PA", async () => {
    vi.mocked(servicePost).mockResolvedValue({
      status: 201,
      data: {
        progress: 75,
        priorAuthorizationId: "pa-1",
        assessmentPendingLock: true,
        assessmentId: "assessment-1",
        assessmentType: "Initial Assessment",
      },
    } as never)

    const result = await createPriorAuthorization({} as CreatePriorAuthorizationDto)

    expect(result).toEqual({
      progress: 75,
      priorAuthorizationId: "pa-1",
      assessmentPendingLock: true,
      assessmentId: "assessment-1",
      assessmentType: "Initial Assessment",
    })
  })

  it("preserves the Re-Assessment lock notice returned after updating a PA", async () => {
    vi.mocked(servicePut).mockResolvedValue({
      status: 200,
      data: {
        progress: null,
        priorAuthorizationId: "pa-2",
        assessmentPendingLock: true,
        assessmentId: "assessment-2",
        assessmentType: "Re-Assessment",
      },
    } as never)

    const result = await updatePriorAuthorization({} as UpdatePriorAuthorizationDto)

    expect(result).toEqual({
      progress: null,
      priorAuthorizationId: "pa-2",
      assessmentPendingLock: true,
      assessmentId: "assessment-2",
      assessmentType: "Re-Assessment",
    })
  })

  it("keeps compatibility with the former numeric create response", async () => {
    vi.mocked(servicePost).mockResolvedValue({ status: 201, data: 60 } as never)

    await expect(createPriorAuthorization({} as CreatePriorAuthorizationDto))
      .resolves.toEqual({ progress: 60 })
  })
})
