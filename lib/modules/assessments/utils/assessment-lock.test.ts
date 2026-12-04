import { describe, expect, it } from "vitest"
import { hasAssessmentLockSignatures } from "./assessment-lock"

describe("assessment lock signatures", () => {
  const signed = { providerSignatureImage: "provider", clientCaregiverId: "caregiver", caregiverSignatureImage: "signature" }

  it("accepts a caregiver image or registered signature", () => {
    expect(hasAssessmentLockSignatures(signed)).toBe(true)
    expect(hasAssessmentLockSignatures({ ...signed, caregiverSignatureImage: null, caregiverSignatureChecked: true })).toBe(true)
  })

  it("requires the provider signature, caregiver identity and caregiver signature", () => {
    expect(hasAssessmentLockSignatures({ ...signed, providerSignatureImage: null })).toBe(false)
    expect(hasAssessmentLockSignatures({ ...signed, clientCaregiverId: "" })).toBe(false)
    expect(hasAssessmentLockSignatures({ ...signed, caregiverSignatureImage: null })).toBe(false)
  })
})
