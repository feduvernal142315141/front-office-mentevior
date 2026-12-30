"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { format } from "date-fns"
import { toast } from "@/lib/compat/sonner"
import { useAllMemberUsers } from "@/lib/modules/data-collection-access/hooks/use-all-member-users"
import {
  createDataCollectionAccess,
  getDataCollectionAccessClients,
  previewDataCollectionAccess,
} from "@/lib/modules/data-collection-access/services/data-collection-access.service"
import {
  toExpiration,
  validateDataCollectionAccessForm,
  type DataCollectionAccessFormErrors,
  type DataCollectionAccessFormValues,
  type ExpirationMode,
} from "@/lib/modules/data-collection-access/form-rules"
import type {
  DataCollectionAccessClientOption,
  DataCollectionAccessPreview,
  DataCollectionAccessRequest,
} from "@/lib/types/data-collection-access.types"

const EMPTY_VALUES: DataCollectionAccessFormValues = {
  providerId: "",
  clientId: "",
  notesStartDate: "",
  notesEndDate: "",
  expirationMode: "duration",
  durationKey: "",
  expirationDate: "",
}

function todayKey(): string {
  return format(new Date(), "yyyy-MM-dd")
}

export function useDataCollectionAccessForm() {
  const [values, setValues] = useState<DataCollectionAccessFormValues>(EMPTY_VALUES)
  const [errors, setErrors] = useState<DataCollectionAccessFormErrors>({})

  const { users, isLoading: isLoadingProviders, error: providersError } = useAllMemberUsers()
  const providerOptions = useMemo(
    () =>
      users
        .filter((u) => u.active && !u.terminated && u.fullName)
        .map((u) => ({ value: u.id, label: u.fullName })),
    [users],
  )

  const [clients, setClients] = useState<DataCollectionAccessClientOption[]>([])
  const [isLoadingClients, setIsLoadingClients] = useState(false)
  const clientOptions = useMemo(() => clients.map((c) => ({ value: c.id, label: c.fullName })), [clients])

  const [preview, setPreview] = useState<DataCollectionAccessPreview | null>(null)
  const [isLoadingPreview, setIsLoadingPreview] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const previewRequestId = useRef(0)

  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const setField = useCallback(<K extends keyof DataCollectionAccessFormValues>(
    key: K,
    value: DataCollectionAccessFormValues[K],
  ) => {
    setValues((prev) => ({ ...prev, [key]: value }))
  }, [])

  // Clients assigned to the chosen provider
  useEffect(() => {
    const providerId = values.providerId
    if (!providerId) {
      setClients([])
      return
    }
    let isActive = true
    setIsLoadingClients(true)
    getDataCollectionAccessClients(providerId)
      .then((list) => {
        if (isActive) setClients(list)
      })
      .catch((err) => {
        if (!isActive) return
        setClients([])
        toast.error(err instanceof Error ? err.message : "Failed to fetch the provider's clients")
      })
      .finally(() => {
        if (isActive) setIsLoadingClients(false)
      })
    return () => {
      isActive = false
    }
  }, [values.providerId])

  const handleProviderChange = useCallback((providerId: string) => {
    setValues((prev) => ({ ...prev, providerId, clientId: "" }))
    setErrors((prev) => ({ ...prev, providerId: undefined, clientId: undefined }))
  }, [])

  const handleClientChange = useCallback((clientId: string) => {
    setField("clientId", clientId)
    setErrors((prev) => ({ ...prev, clientId: undefined }))
  }, [setField])

  const handleRangeChange = useCallback((start: string, end: string) => {
    setValues((prev) => ({ ...prev, notesStartDate: start, notesEndDate: end }))
    setErrors((prev) => ({ ...prev, dateRange: undefined }))
  }, [])

  const handleExpirationModeChange = useCallback((mode: ExpirationMode) => {
    setField("expirationMode", mode)
    setErrors((prev) => ({ ...prev, expiration: undefined }))
  }, [setField])

  const handleDurationChange = useCallback((durationKey: string) => {
    setValues((prev) => ({ ...prev, expirationMode: "duration", durationKey }))
    setErrors((prev) => ({ ...prev, expiration: undefined }))
  }, [])

  const handleExpirationDateChange = useCallback((expirationDate: string) => {
    setValues((prev) => ({ ...prev, expirationMode: "date", expirationDate }))
    setErrors((prev) => ({ ...prev, expiration: undefined }))
  }, [])

  const expiration = useMemo(() => toExpiration(values), [values])
  const canPreview =
    Boolean(values.providerId && values.clientId && values.notesStartDate && values.notesEndDate) &&
    values.notesStartDate <= values.notesEndDate

  const request = useMemo<DataCollectionAccessRequest | null>(
    () =>
      canPreview
        ? {
            providerId: values.providerId,
            clientId: values.clientId,
            notesStartDate: values.notesStartDate,
            notesEndDate: values.notesEndDate,
            expiration,
          }
        : null,
    [canPreview, values.providerId, values.clientId, values.notesStartDate, values.notesEndDate, expiration],
  )

  // Notes covered and, once chosen, the exact expiry; refreshed on every change
  useEffect(() => {
    if (!request) {
      setPreview(null)
      setPreviewError(null)
      return
    }
    const requestId = ++previewRequestId.current
    setIsLoadingPreview(true)
    setPreviewError(null)
    previewDataCollectionAccess(request)
      .then((result) => {
        if (requestId === previewRequestId.current) setPreview(result)
      })
      .catch((err) => {
        if (requestId !== previewRequestId.current) return
        setPreview(null)
        setPreviewError(err instanceof Error ? err.message : "Failed to load the notes in that range")
      })
      .finally(() => {
        if (requestId === previewRequestId.current) setIsLoadingPreview(false)
      })
  }, [request])

  const hasNoNotes = !isLoadingPreview && preview !== null && preview.notesCount === 0

  /** Validates and opens the summary; nothing is saved until it is confirmed */
  const openSummary = useCallback(() => {
    const found = validateDataCollectionAccessForm(values, todayKey())
    setErrors(found)
    if (Object.keys(found).length > 0) return false
    if (isLoadingPreview || !preview) return false
    if (preview.notesCount === 0) {
      setErrors({ dateRange: "There are no notes for this provider and client between those dates" })
      return false
    }
    setIsConfirmOpen(true)
    return true
  }, [values, preview, isLoadingPreview])

  const confirm = useCallback(async (): Promise<string | null> => {
    if (!request || !request.expiration) return null
    setIsSaving(true)
    try {
      const id = await createDataCollectionAccess(request)
      toast.success("Data collection unlocked")
      setIsConfirmOpen(false)
      return id || "created"
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to unlock data collection")
      return null
    } finally {
      setIsSaving(false)
    }
  }, [request])

  const providerName = providerOptions.find((o) => o.value === values.providerId)?.label ?? ""
  const clientName = clientOptions.find((o) => o.value === values.clientId)?.label ?? ""

  return {
    values,
    errors,
    today: todayKey(),
    providerOptions,
    isLoadingProviders,
    providersError,
    clientOptions,
    isLoadingClients,
    providerName,
    clientName,
    handleProviderChange,
    handleClientChange,
    handleRangeChange,
    handleExpirationModeChange,
    handleDurationChange,
    handleExpirationDateChange,
    preview,
    isLoadingPreview,
    previewError,
    hasNoNotes,
    openSummary,
    isConfirmOpen,
    setIsConfirmOpen,
    confirm,
    isSaving,
  }
}
