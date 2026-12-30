import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AppointmentNoteCategory, AppointmentNoteCategoryItem } from "@/lib/types/appointment-note.types"

const upsert = vi.fn()
const remove = vi.fn()
vi.mock("@/lib/modules/client-service-plan/services/client-data-collection-values.service", () => ({
  upsertClientDataCollectionValue: (...args: unknown[]) => upsert(...args),
  deleteClientDataCollectionValue: (...args: unknown[]) => remove(...args),
}))

import {
  applySavedChanges,
  diffUnlockedDataCollection,
  mergeUnsavedItems,
  pendingUnlockedItemIds,
  saveUnlockedDataCollection,
  type SavedDataCollectionChange,
} from "./save-unlocked-data-collection"

function item(id: string, value: number | null, dataCollectionId: string | null, env: string | null = null) {
  return { id, name: id, dataCollectionId, value, environmentalChange: env } as AppointmentNoteCategoryItem
}

function categories(...items: AppointmentNoteCategoryItem[]) {
  return [{ id: "cat", name: "Behaviors", items }] as unknown as AppointmentNoteCategory[]
}

const LOADED = categories(item("a", 1, "rec-a"), item("b", 2, "rec-b"), item("c", null, null), item("d", 4, "rec-d"))
const TYPED = {
  a: { value: 10, environmentalChange: "" },
  b: { value: 20, environmentalChange: "Noise" },
  c: { value: 30, environmentalChange: "" },
  d: { value: null, environmentalChange: "" },
}

async function failingSave() {
  const saved: SavedDataCollectionChange[] = []
  await expect(
    saveUnlockedDataCollection({
      appointmentId: "appt",
      date: "2026-12-15",
      changes: diffUnlockedDataCollection(LOADED, TYPED),
      onSaved: (change) => saved.push(change),
    }),
  ).rejects.toThrow("Network down")
  return saved
}

describe("partial save of an unlocked note · SCRUM-309", () => {
  beforeEach(() => {
    upsert.mockReset()
    remove.mockReset()
  })

  it("keeps what did not reach backend and sends only that on retry, emptied values included", async () => {
    upsert.mockResolvedValueOnce("rec-a").mockRejectedValueOnce(new Error("Network down"))
    const saved = await failingSave()
    const current = applySavedChanges(LOADED, saved)

    expect([...pendingUnlockedItemIds(current, TYPED)].sort()).toEqual(["b", "c", "d"])
    const retry = diffUnlockedDataCollection(current, TYPED)
    expect(retry.upserts.map((change) => change.itemId)).toEqual(["b", "c"])
    expect(retry.deletes).toEqual(["rec-d"])
  })

  it("an accepted new record keeps its id, so emptying it later deletes it", async () => {
    upsert.mockResolvedValueOnce("rec-a").mockResolvedValueOnce("rec-b").mockResolvedValueOnce("rec-c")
    remove.mockRejectedValueOnce(new Error("Network down"))
    const current = applySavedChanges(LOADED, await failingSave())

    expect([...pendingUnlockedItemIds(current, TYPED)]).toEqual(["d"])
    const emptied = { ...TYPED, c: { value: null, environmentalChange: "" } }
    expect(diffUnlockedDataCollection(current, emptied).deletes).toEqual(["rec-c", "rec-d"])
  })

  it("a reload of the note keeps unsaved entries and takes the rest from backend", async () => {
    upsert.mockResolvedValueOnce("rec-a").mockRejectedValueOnce(new Error("Network down"))
    const baseline = applySavedChanges(LOADED, await failingSave())
    // Someone else changed `a`, which was already saved; the others are still the old values
    const reloaded = categories(item("a", 11, "rec-a"), item("b", 2, "rec-b"), item("c", null, null), item("d", 4, "rec-d"))

    const form = mergeUnsavedItems(baseline, reloaded, TYPED)
    expect(form).toEqual({
      a: { value: 11, environmentalChange: "" },
      b: { value: 20, environmentalChange: "Noise" },
      c: { value: 30, environmentalChange: "" },
      d: { value: null, environmentalChange: "" },
    })
    expect([...pendingUnlockedItemIds(reloaded, form)].sort()).toEqual(["b", "c", "d"])
  })

  it("an entry that did reach backend is no longer pending after the reload", () => {
    const reloaded = categories(item("a", 10, "rec-a"), item("b", 2, "rec-b"), item("c", null, null), item("d", 4, "rec-d"))
    const form = mergeUnsavedItems(LOADED, reloaded, TYPED)
    expect(pendingUnlockedItemIds(reloaded, form).has("a")).toBe(false)
  })
})
