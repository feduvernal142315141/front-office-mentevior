import { describe, expect, it } from "vitest"
import { normalizeDashboardSummary } from "./normalize-summary"
import { toOwnProfileHref } from "./safe-href"

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const CLIENT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"

describe("normalizeDashboardSummary · SCRUM-311", () => {
  it("links an expired credential to its owner's credentials tab when the backend sends no href", () => {
    const summary = normalizeDashboardSummary({
      expiring: {
        items: [{ id: "c1", kind: "CREDENTIAL", title: "BCBA", subject: "Lidia", daysRemaining: -1, userId: USER_ID }],
        total: 1,
      },
    })
    expect(summary.expiring?.items[0].href).toBe(`/users/${USER_ID}/manager?tab=credentials`)
  })

  it("keeps a valid backend href and drops an external one", () => {
    const summary = normalizeDashboardSummary({
      expiring: {
        items: [
          { id: "c1", kind: "CREDENTIAL", title: "BCBA", daysRemaining: 3, href: "/users/x/manager?tab=credentials" },
          { id: "c2", kind: "HR_DOCUMENT", title: "TB Test", daysRemaining: 3, href: "https://evil.example" },
        ],
        total: 2,
      },
    })
    expect(summary.expiring?.items[0].href).toBe("/users/x/manager?tab=credentials")
    expect(summary.expiring?.items[1].href).toBeUndefined()
  })

  it("reads the new Action Center counts and the pending documents per owner", () => {
    const summary = normalizeDashboardSummary({
      actionCenter: { total: 0, byKind: {}, hrDocumentsPending: 2, deniedBatchClaims: "3", newApplicants: 0 },
      clientDocumentsPendingItems: [
        { ownerId: CLIENT_ID, ownerName: "SofiaS Rios", pendingCount: 7, documentNames: ["BIP", "IEP"] },
        { ownerId: "x", ownerName: "No count", pendingCount: 0 },
      ],
      hrDocumentsPendingItems: [{ ownerId: USER_ID, ownerName: "Miriam", pendingCount: 2 }],
    })
    expect(summary.actionCenter).toMatchObject({ hrDocumentsPending: 2, deniedBatchClaims: 3, newApplicants: 0 })
    expect(summary.clientDocumentsPendingItems).toEqual([
      {
        ownerId: CLIENT_ID,
        ownerName: "SofiaS Rios",
        pendingCount: 7,
        documentNames: ["BIP", "IEP"],
        href: `/clients/${CLIENT_ID}/profile?step=documents`,
      },
    ])
    expect(summary.hrDocumentsPendingItems?.[0].href).toBe(`/users/${USER_ID}/manager?tab=documents`)
  })

  it("reads who still has to sign a monthly document", () => {
    const summary = normalizeDashboardSummary({
      clinicalMonthliesPendingSignature: [
        { id: "m1", clientName: "SofiaS Rios", pendingSigners: ["Lidia Rodriguez"], awaitingMySignature: false },
      ],
    })
    expect(summary.clinicalMonthliesPendingSignature?.[0]).toMatchObject({
      pendingSigners: ["Lidia Rodriguez"],
      awaitingMySignature: false,
    })
  })
})

describe("toOwnProfileHref", () => {
  it("opens the logged-in user's own page in My profile", () => {
    expect(toOwnProfileHref(`/users/${USER_ID}/manager?tab=credentials`, USER_ID)).toBe(
      "/my-profile/manager?tab=credentials",
    )
  })

  it("leaves other users' pages untouched", () => {
    expect(toOwnProfileHref(`/users/${USER_ID}/manager?tab=documents`, "someone-else")).toBe(
      `/users/${USER_ID}/manager?tab=documents`,
    )
  })
})
