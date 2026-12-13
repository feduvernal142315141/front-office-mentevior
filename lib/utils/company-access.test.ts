import { describe, expect, it } from "vitest"
import { ADMINISTRATION_MEMBER_USER_TYPE_ID, canViewCompanyScope } from "./company-access"

describe("canViewCompanyScope · SCRUM-311", () => {
  it("allows SuperAdmin", () => {
    expect(canViewCompanyScope({ role: "SuperAdmin", memberUserTypes: [] })).toBe(true)
    expect(canViewCompanyScope({ role: "super_admin", memberUserTypes: [] })).toBe(true)
  })

  it("allows the Administration member type", () => {
    expect(canViewCompanyScope({ role: "Provider", memberUserTypes: [ADMINISTRATION_MEMBER_USER_TYPE_ID] })).toBe(true)
  })

  it("does not allow Admin or Administrator role names alone", () => {
    expect(canViewCompanyScope({ role: "Admin", memberUserTypes: [] })).toBe(false)
    expect(canViewCompanyScope({ role: "Administrator", memberUserTypes: ["other"] })).toBe(false)
  })

  it("does not allow a missing user", () => {
    expect(canViewCompanyScope(null)).toBe(false)
  })
})
