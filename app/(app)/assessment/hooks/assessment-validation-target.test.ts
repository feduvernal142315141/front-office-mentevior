import { describe, expect, it } from "vitest"
import { findAssessmentValidationTarget } from "./assessment-validation-target"

const fields = [
  { field: "categoriesItems" },
  { field: "places-of-service-category-a", filled: false },
  { field: "otherServicesOther" },
  { field: "billingCodesSection" },
  { field: "billing-code-0" },
  { field: "billing-code-pos-0", filled: true },
  { field: "billing-code-pos-1", filled: false },
]

describe("assessment validation focus", () => {
  it("targets the empty billing POS instead of category POS or the billing row", () => {
    expect(findAssessmentValidationTarget(
      "Places of service is required when Recommended Services is shown.", fields,
    )).toBe("billing-code-pos-1")
  })

  it("keeps category POS errors in Assessment Categories", () => {
    expect(findAssessmentValidationTarget(
      "Places of service is required when Assessment Categories is shown.", fields,
    )).toBe("places-of-service-category-a")
  })

  it("does not jump to an unrelated section when no matching empty POS remains", () => {
    expect(findAssessmentValidationTarget(
      "Places of service cannot be empty when Recommended Services is shown.",
      fields.filter(field => field.field !== "billing-code-pos-1"),
    )).toBeNull()
  })

  it("preserves matching for other field errors", () => {
    expect(findAssessmentValidationTarget("Billing codes are required when Recommended Services is shown.", fields))
      .toBe("billingCodesSection")
  })
})
