import { describe, expect, it } from "vitest"
import { deduplicateAssessmentProviderFiles } from "./provider-files"

const visibleProvider = {
  providerSource: "providerOnFile",
  type: "Speech Pathology",
  name: "HappySpeech",
  contactIformation: "5551234 / provider@example.com",
}

describe("deduplicateAssessmentProviderFiles", () => {
  it("collapses a legacy copy without an id into its identified provider", () => {
    expect(deduplicateAssessmentProviderFiles([
      visibleProvider,
      { ...visibleProvider, providerOnFileId: "provider-1" },
    ])).toEqual([
      { ...visibleProvider, providerOnFileId: "provider-1" },
    ])
  })

  it("collapses the same visible provider even when its source changed", () => {
    const clientProvider = {
      ...visibleProvider,
      providerSource: "provider",
    }

    expect(deduplicateAssessmentProviderFiles([
      clientProvider,
      visibleProvider,
    ])).toEqual([clientProvider])
  })

  it("keeps different identified providers even when their visible data matches", () => {
    expect(deduplicateAssessmentProviderFiles([
      { ...visibleProvider, providerOnFileId: "provider-1" },
      { ...visibleProvider, providerOnFileId: "provider-2" },
    ])).toHaveLength(2)
  })
})
