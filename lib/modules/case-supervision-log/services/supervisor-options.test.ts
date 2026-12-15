import { beforeEach, describe, expect, it, vi } from "vitest"
import { getProvidersByClientId } from "@/lib/modules/providers/services/providers.service"
import { getUsers } from "@/lib/modules/users/services/users.service"
import { getSupervisorOptions } from "./supervisor-options"
import type { ClientProvider } from "@/lib/types/provider.types"
import type { MemberUserListItem } from "@/lib/types/user.types"

vi.mock("@/lib/modules/providers/services/providers.service", () => ({ getProvidersByClientId: vi.fn() }))
vi.mock("@/lib/modules/users/services/users.service", () => ({ getUsers: vi.fn() }))
const provider = (userId: string, overrides: Partial<ClientProvider> = {}): ClientProvider => ({
  id: `assignment-${userId}`, clientId: "client", userId, fullName: userId,
  roleName: "Admin", active: true, terminated: false, isPrimary: false, ...overrides,
})
const user = (id: string, types: string[], overrides: Partial<MemberUserListItem> = {}): MemberUserListItem => ({
  id, fullName: `Name ${id}`, email: "", hiringDate: "", active: true,
  terminated: false, memberUserTypeNames: types, ...overrides,
})

beforeEach(() => vi.resetAllMocks())

describe("Case Supervision Log supervisors", () => {
  it("requires a client before querying providers", async () => {
    expect(await getSupervisorOptions("all")).toEqual([])
    expect(await getSupervisorOptions("")).toEqual([])
    expect(getProvidersByClientId).not.toHaveBeenCalled()
    expect(getUsers).not.toHaveBeenCalled()
  })

  it("includes only assigned, active BCBA/BCaBA users, using professional type rather than permissions role", async () => {
    vi.mocked(getProvidersByClientId).mockResolvedValue([
      provider("bcba"), provider("bcaba"), provider("rbt", { roleName: "BCBA" }),
      provider("inactive"), provider("terminated"), provider("disabled-assignment", { active: false }),
    ])
    vi.mocked(getUsers).mockResolvedValue({ users: [
      user("bcba", ["BCBA"]), user("bcaba", ["RBT", " BCaBA "]), user("rbt", ["RBT"]),
      user("other-client", ["BCBA"]), user("inactive", ["BCBA"], { active: false }),
      user("terminated", ["BCaBA"], { terminated: true }), user("disabled-assignment", ["BCBA"]),
    ], totalCount: 7 })
    expect(await getSupervisorOptions("client")).toEqual([
      { value: "bcba", label: "Name bcba" }, { value: "bcaba", label: "Name bcaba" },
    ])
    expect(getProvidersByClientId).toHaveBeenCalledWith("client")
  })

  it("finds assigned providers beyond the first users page", async () => {
    vi.mocked(getProvidersByClientId).mockResolvedValue([provider("late")])
    vi.mocked(getUsers)
      .mockResolvedValueOnce({ users: Array.from({ length: 100 }, (_, i) => user(`other-${i}`, ["BCBA"])), totalCount: 101 })
      .mockResolvedValueOnce({ users: [user("late", ["BCBA"])], totalCount: 101 })
    expect(await getSupervisorOptions("client")).toEqual([{ value: "late", label: "Name late" }])
    expect(getUsers).toHaveBeenLastCalledWith({ page: 1, pageSize: 100 })
  })

  it("returns no options for a client without providers", async () => {
    vi.mocked(getProvidersByClientId).mockResolvedValue([])
    expect(await getSupervisorOptions("client")).toEqual([])
    expect(getUsers).not.toHaveBeenCalled()
  })

  it("does not reuse eligibility when a provider is removed before creation", async () => {
    vi.mocked(getProvidersByClientId).mockResolvedValueOnce([provider("bcba")]).mockResolvedValueOnce([])
    vi.mocked(getUsers).mockResolvedValue({ users: [user("bcba", ["BCBA"])], totalCount: 1 })
    expect(await getSupervisorOptions("client")).toHaveLength(1)
    expect(await getSupervisorOptions("client")).toEqual([])
  })

  it("propagates lookup errors so creation cannot proceed without verification", async () => {
    vi.mocked(getProvidersByClientId).mockRejectedValue(new Error("Unavailable"))
    await expect(getSupervisorOptions("client")).rejects.toThrow("Unavailable")
    vi.mocked(getProvidersByClientId).mockResolvedValue([provider("bcba")])
    vi.mocked(getUsers).mockRejectedValue(new Error("Users unavailable"))
    await expect(getSupervisorOptions("client")).rejects.toThrow("Users unavailable")
  })
})
