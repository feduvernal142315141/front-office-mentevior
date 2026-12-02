import { beforeEach, describe, expect, it, vi } from "vitest"
import { serviceGet } from "@/lib/services/baseService"
import { getAssessmentDataByClient } from "./client-category-items.service"

vi.mock("@/lib/services/baseService", () => ({
  serviceGet: vi.fn(),
}))

describe("getAssessmentDataByClient", () => {
  beforeEach(() => {
    vi.mocked(serviceGet).mockReset()
  })

  it("preserves provider identity when loading a reassessment draft", async () => {
    vi.mocked(serviceGet).mockResolvedValue({
      status: 200,
      data: {
        clientId: "client-1",
        assessmentType: "RE_ASSESSMENT",
        providerFiles: [
          {
            providerOnFileId: "provider-1",
            providerSource: "providerOnFile",
            type: "Speech Pathology",
            name: "HappySpeech",
            contactInformation: "5551234 / provider@example.com",
          },
          {
            providerSource: "providerOnFile",
            type: "Speech Pathology",
            name: "HappySpeech",
            contactInformation: "5551234 / provider@example.com",
          },
        ],
      },
    } as never)

    const draft = await getAssessmentDataByClient("client-1", "RE_ASSESSMENT")

    expect(serviceGet).toHaveBeenCalledWith(
      "/client-service-plan/client/client-1/assessment-data?assessmentType=RE_ASSESSMENT",
    )
    expect(draft.providerFiles).toEqual([
      {
        providerOnFileId: "provider-1",
        providerSource: "providerOnFile",
        type: "Speech Pathology",
        name: "HappySpeech",
        contactIformation: "5551234 / provider@example.com",
      },
    ])
  })
})
