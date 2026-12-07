import { beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("@/lib/services/baseService", () => ({ serviceGet: vi.fn(), serviceGetSilent: vi.fn(), servicePost: vi.fn(), servicePut: vi.fn(), servicePutSilent: vi.fn(), serviceDelete: vi.fn(), servicePatch: vi.fn() }))
vi.mock("@/lib/modules/client-addresses/services/client-addresses.service", () => ({ getClientAddressById: vi.fn() }))
vi.mock("@/lib/modules/clients/services/clients.service", () => ({ getClientById: vi.fn() }))
import { serviceGetSilent, servicePutSilent } from "@/lib/services/baseService"
import { getAppointmentEditContext, updateAppointmentApi, AppointmentEditConfirmationRequired } from "./appointments.service"
import type { AppointmentApiPayload } from "@/lib/types/appointment.types"

const payload: AppointmentApiPayload & { id: string } = { id: "appointment-a", clientId: "client-a", clientAddressId: "address-a", billingCodeId: "code-a", cantUnit: 4, units: 4, date: "2026-12-06", timeInit: "09:00:00", timeEnd: "10:00:00", typeEvent: "Session Note", providerId: "provider-a", priorAuthorizationId: "pa-a", clinicalDataConfirmationToken: "snapshot", removeSupervision: true }

describe("appointment edit API", () => {
  beforeEach(() => vi.resetAllMocks())
  it("fetches the server's clinical state without changing the appointment", async () => {
    const context = { locked: true, hasNote: true, hasData: false, confirmationToken: "snapshot" }
    vi.mocked(serviceGetSilent).mockResolvedValue({ status: 200, data: context } as never)
    expect(await getAppointmentEditContext("appointment-a")).toEqual(context)
    expect(serviceGetSilent).toHaveBeenCalledWith("/appointment/appointment-a/edit-context")
    expect(servicePutSilent).not.toHaveBeenCalled()
  })
  it("returns a typed conflict for renewed confirmation without retrying automatically", async () => {
    vi.mocked(servicePutSilent).mockResolvedValue({ status: 409, data: { message: "Confirm again", details: "APPOINTMENT_EDIT_CONFIRMATION_REQUIRED" } } as never)
    await expect(updateAppointmentApi(payload)).rejects.toBeInstanceOf(AppointmentEditConfirmationRequired)
    expect(servicePutSilent).toHaveBeenCalledTimes(1)
  })
  it("passes the exact confirmation and supervision removal to the atomic update", async () => {
    vi.mocked(servicePutSilent).mockResolvedValue({ status: 200, data: "appointment-a" } as never)
    expect(await updateAppointmentApi(payload)).toBe("appointment-a")
    expect(servicePutSilent).toHaveBeenCalledWith("/appointment", payload)
  })
  it("retains the server's Locked message", async () => {
    vi.mocked(servicePutSilent).mockResolvedValue({ status: 422, data: { message: "No puedes editar esta cita porque su nota está bloqueada" } } as never)
    await expect(updateAppointmentApi(payload)).rejects.toThrow("No puedes editar esta cita porque su nota está bloqueada")
  })
})
