import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/modules/schedules/services/appointments.service", () => ({ getAppointmentsByClient: vi.fn() }))

import { unsavedDaysNotice } from "./unsaved-days-notice"
import { deriveNoteStatusInfo } from "@/app/(app)/session-note/hooks/useNoteStatus"
import type { Appointment } from "@/lib/types/appointment.types"

const NOW = new Date("2026-12-15T00:00:00Z")
const NO_ACCESS = "cannot be saved without an active Data Collection access."

function notice(accessUntilByDay: Record<string, string | null>, days = Object.keys(accessUntilByDay)) {
  const appointments = Object.entries(accessUntilByDay).map(
    ([date, until]) => ({ id: date, date, blocked: true, dataCollectionAccessUntil: until }) as unknown as Appointment,
  )
  return unsavedDaysNotice({
    unsavedDays: new Set(days),
    isBaselineDate: () => false,
    appointments,
    appointmentsByDate: new Map(appointments.map((apt) => [apt.id, apt])),
    records: [],
    now: NOW,
  })
}

describe("Retry save of datasheet days · SCRUM-309", () => {
  it("is off when the access of every pending day was revoked or ended", () => {
    const result = notice({ "2026-12-01": null, "2026-12-02": "2026-12-14T00:00:00Z" })
    expect(result.accessLost).toBe(true)
    expect(result.message).toContain(`2 days were not saved. Your entries are still here, but they ${NO_ACCESS}`)
  })

  it("stays on while some pending day can still be saved", () => {
    const result = notice({ "2026-12-01": null, "2026-12-02": "2026-12-20T00:00:00Z" })
    expect(result.accessLost).toBe(false)
    expect(result.message).toContain("Retry to save only what is pending.")
  })

  it("stays on for a day whose session is not loaded", () => {
    expect(notice({}, ["2026-12-01"]).accessLost).toBe(false)
  })

  it("a note whose access was revoked cannot save, so its retry is off too", () => {
    expect(deriveNoteStatusInfo("close", false, null, NOW).canSave).toBe(false)
  })
})
