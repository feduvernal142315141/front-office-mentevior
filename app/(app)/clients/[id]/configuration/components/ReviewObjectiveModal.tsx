"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { X } from "lucide-react"
import { Button } from "@/components/custom/Button"
import { Textarea } from "@/components/ui/textarea"

interface ReviewObjectiveModalProps {
  isOpen: boolean
  objectiveName: string
  onClose: () => void
  /** Rejects with the reason to show when backend refuses the review */
  onConfirm: (justification: string) => Promise<void>
}

/**
 * "Mark as reviewed": a clinician confirms that a closed objective flagged `needsReview`
 * (its data changed after it was closed) stays closed. The justification is required.
 */
export function ReviewObjectiveModal({ isOpen, objectiveName, onClose, onConfirm }: ReviewObjectiveModalProps) {
  const [justification, setJustification] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      setJustification("")
      setError(null)
    }
  }, [isOpen])

  if (!isOpen) return null

  const trimmed = justification.trim()
  const close = () => {
    if (!saving) onClose()
  }
  const submit = async () => {
    if (!trimmed || saving) return
    setSaving(true)
    setError(null)
    try {
      await onConfirm(trimmed)
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Failed to mark the objective as reviewed")
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <>
      <div className="fixed inset-0 z-80 bg-black/50 backdrop-blur-sm" onClick={close} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-objective-title"
        className="fixed left-1/2 top-1/2 z-80 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2"
      >
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
            <h2 id="review-objective-title" className="text-lg font-semibold text-gray-900">
              Mark as reviewed
            </h2>
            <button
              type="button"
              onClick={close}
              disabled={saving}
              aria-label="Close"
              className="rounded-lg p-2 transition-colors hover:bg-gray-100 disabled:opacity-50"
            >
              <X className="h-5 w-5 text-gray-600" />
            </button>
          </div>

          <div className="space-y-4 px-6 py-5">
            <p className="text-sm leading-relaxed text-gray-700">
              The data changed after this objective was closed. Confirm it stays closed and explain why.
            </p>
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-900">
              {objectiveName}
            </p>
            <div>
              <label htmlFor="review-justification" className="mb-1.5 block text-sm font-medium text-gray-700">
                Justification <span className="text-[#2563EB]">*</span>
              </label>
              <Textarea
                id="review-justification"
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                rows={4}
                maxLength={1000}
                disabled={saving}
                placeholder="Why the objective stays closed"
                autoFocus
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-gray-200 bg-gray-50 px-6 py-4">
            <Button type="button" variant="ghost" onClick={close} disabled={saving}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void submit()} disabled={!trimmed || saving} className="min-w-[140px]">
              {saving ? "Saving…" : "Keep closed"}
            </Button>
          </div>
        </div>
      </div>
    </>,
    document.body,
  )
}
