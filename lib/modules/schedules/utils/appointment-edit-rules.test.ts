import { describe, expect, it } from "vitest"
import { clinicalChangeKey, clinicalChangeMessage, hasClinicalRecords, resetForClient, type AppointmentEditContext } from "./appointment-edit-rules"

const original = { clientId: "client-a", billingCodeId: "code-a" }
const context: AppointmentEditContext = { locked: false, hasNote: false, hasData: false, confirmationToken: "snapshot" }

describe("appointment edit consequences", () => {
  it("does not delete records for time-only changes or returning to original selection", () => {
    expect(clinicalChangeKey(original, original)).toBe("")
  })
  it("invalidates a previous confirmation when the target client or billing code changes", () => {
    expect(clinicalChangeKey(original, { ...original, clientId: "client-b" })).not.toBe(clinicalChangeKey(original, { ...original, clientId: "client-c" }))
    expect(clinicalChangeKey(original, { ...original, billingCodeId: "code-b" })).not.toBe(clinicalChangeKey(original, { ...original, billingCodeId: "code-c" }))
  })
  it("combines client and billing-code changes into one consequence", () => {
    expect(clinicalChangeKey(original, { clientId: "client-b", billingCodeId: "code-b" })).toBe("client:client-b")
  })
  it("requires confirmation for any existing clinical record but not empty appointments", () => {
    expect(hasClinicalRecords(context)).toBe(false)
    for (const field of ["hasNote", "hasData", "hasAssessment"]) {
      expect(hasClinicalRecords({ ...context, [field]: true })).toBe(true)
    }
  })
  it("names only the records that will be removed", () => {
    const note = clinicalChangeMessage({ ...context, hasNote: true }, false, "97153")
    expect(note).toContain("Billing Code 97153")
    expect(note).toContain("se eliminará la nota")
    expect(note).not.toContain("datos recolectados")
    const data = clinicalChangeMessage({ ...context, hasData: true }, true, "97153")
    expect(data).toContain("limpiará los demás campos")
    expect(data).toContain("se eliminarán los datos recolectados")
    expect(data).not.toContain("la nota")
    expect(clinicalChangeMessage({ ...context, hasNote: true, hasData: true }, true, "97153")).toContain("la nota y los datos recolectados")
    expect(clinicalChangeMessage({ ...context, hasAssessment: true }, true, "97151")).toContain("la evaluación")
  })
  it("clears schedule, location, code, authorization and supervision while retaining the new client", () => {
    const reset = resetForClient("client-b")
    expect(reset.clientId).toBe("client-b")
    for (const field of ["date", "startTime", "endTime", "placeOfServiceAddressId", "billingCodeId", "priorAuthorizationId"] as const) expect(reset[field]).toBe("")
    expect(reset.addSupervision).toBe(false)
    expect(reset.supervision.providerId).toBe("")
    expect(reset.validatedUnits).toBeNull()
  })
})
