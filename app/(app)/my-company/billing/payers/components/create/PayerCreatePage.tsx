"use client"

import { useRouter } from "next/navigation"
import type { LucideIcon } from "lucide-react"
import { Building2, ChevronDown, ShieldCheck } from "lucide-react"
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { useFieldArray, useForm, useWatch, type FieldErrors } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Card } from "@/components/custom/Card"
import { FloatingSelect } from "@/components/custom/FloatingSelect"
import { FormBottomBar } from "@/components/custom/FormBottomBar"
import { useCreatePayer } from "@/lib/modules/payers/hooks/use-create-payer"
import { Skeleton } from "@/components/ui/skeleton"
import { usePayerCatalogs } from "@/lib/modules/payers/hooks/use-payer-catalogs"
import { useCountries } from "@/lib/modules/addresses/hooks/use-countries"
import { useStates } from "@/lib/modules/addresses/hooks/use-states"
import { PAYER_SOURCE, type PayerSource, type LocalInsurancePlanRate } from "@/lib/types/payer.types"
import { payerFullFormSchema, getPayerBaseFormDefaults, type PayerFullFormValues } from "@/lib/schemas/payer-form.schema"
import { normalizePhone } from "@/lib/utils/phone-format"
import { useAuth } from "@/lib/hooks/use-auth"
import { usePayersPermissionFallback } from "../../hooks/usePayersPermissionFallback"
import { PayerBaseForm } from "../shared/PayerBaseForm"
import { PlanSection } from "../shared/PlanSection"
import { RateModal, type RateFormValues } from "../shared/RateModal"
import { usePlanTypeCatalog } from "@/lib/modules/payers/hooks/use-plan-type-catalog"
import { useCurrencyCatalog } from "@/lib/modules/currencies/hooks/use-currency-catalog"
import { getBillingCodes } from "@/lib/modules/billing-codes/services/billing-codes.service"
import type { BillingCodeListItem } from "@/lib/types/billing-code.types"
import { cn } from "@/lib/utils"

interface PayerCreatePageProps {
  source: PayerSource
  initialCatalogId?: string
  initialName?: string
}

interface SourcePageContent {
  heading: string
  description: string
  icon: LucideIcon
  catalogLabel?: string
}

const SOURCE_PAGE_CONTENT: Partial<Record<PayerSource, SourcePageContent>> = {
  [PAYER_SOURCE.MANUAL]: {
    heading: "Create Payer Manually",
    description: "Set up a payer profile from scratch with full control over contact and address information.",
    icon: Building2,
  },
  [PAYER_SOURCE.CATALOG]: {
    heading: "Create Payer from Catalog",
    description: "Pick an insurance from catalog, review details, and create the payer in one page.",
    icon: ShieldCheck,
    catalogLabel: "Insurance catalog",
  },
}

export function PayerCreatePage({ source, initialCatalogId, initialName }: PayerCreatePageProps) {
  const router = useRouter()
  const { hydrated } = useAuth()
  const { canCreatePayers } = usePayersPermissionFallback()
  const { create, isLoading, error: createError } = useCreatePayer()
  const [submitError, setSubmitError] = useState<string | null>(null)
  const {
    privateInsurances,
    clearingHouses,
    isLoading: isLoadingCatalogs,
  } = usePayerCatalogs()
  const claimMdClearingHouse = clearingHouses.find(
    (house) => house.name.replace(/[\s.]/g, "").toLowerCase() === "claimmd",
  )
  const [selectedCatalogId, setSelectedCatalogId] = useState(initialCatalogId ?? "")
  /** User removed catalog logo preview — avoid re-showing from existingLogoUrl */
  const [catalogLogoDismissed, setCatalogLogoDismissed] = useState(false)
  const { countries, isLoading: isLoadingCountries } = useCountries()
  const [selectedCountryId, setSelectedCountryId] = useState<string | null>(null)
  const { states, isLoading: isLoadingStates } = useStates(selectedCountryId)

  // Plans + rates state
  const [planRates, setPlanRates] = useState<Record<string, LocalInsurancePlanRate[]>>({})
  const [ratesErrorByPlan, setRatesErrorByPlan] = useState<Record<string, boolean>>({})
  const ratesSectionRef = useRef<HTMLDivElement>(null)
  const [isRateModalOpen, setIsRateModalOpen] = useState(false)
  const [activeRatePlanId, setActiveRatePlanId] = useState<string | null>(null)
  const [editingRate, setEditingRate] = useState<LocalInsurancePlanRate | null>(null)
  const [generalExpanded, setGeneralExpanded] = useState(true)

  // Plan & Rate catalogs
  const { planTypes, isLoading: isLoadingPlanTypes } = usePlanTypeCatalog()
  const { currencies, isLoading: isLoadingCurrencies } = useCurrencyCatalog()
  const [catalogBillingCodes, setCatalogBillingCodes] = useState<BillingCodeListItem[]>([])
  const [isLoadingBillingCodes, setIsLoadingBillingCodes] = useState(false)

  useEffect(() => {
    let active = true
    setIsLoadingBillingCodes(true)
    getBillingCodes({ page: 0, pageSize: 100 })
      .then((result) => { if (active) setCatalogBillingCodes(result.billingCodes ?? []) })
      .catch(() => {})
      .finally(() => { if (active) setIsLoadingBillingCodes(false) })
    return () => { active = false }
  }, [])

  const form = useForm<PayerFullFormValues>({
    resolver: zodResolver(payerFullFormSchema),
    defaultValues: {
      ...getPayerBaseFormDefaults(),
      name: initialName ?? "",
    },
    mode: "onBlur",
  })

  useEffect(() => {
    if (claimMdClearingHouse) {
      form.setValue("planTypeId", claimMdClearingHouse.id, { shouldValidate: true })
    }
  }, [claimMdClearingHouse, form])

  const { fields: planFields, prepend: prependPlan, remove: removePlan } = useFieldArray({
    control: form.control,
    name: "payerPlans",
  })

  useEffect(() => {
    setPlanRates((prev) => {
      const next = { ...prev }
      const currentIds = new Set(planFields.map((field) => field.id))

      for (const field of planFields) {
        if (!next[field.id]) next[field.id] = []
      }

      for (const key of Object.keys(next)) {
        if (!currentIds.has(key)) delete next[key]
      }

      return next
    })

    setRatesErrorByPlan((prev) => {
      const next = { ...prev }
      const currentIds = new Set(planFields.map((field) => field.id))

      for (const field of planFields) {
        if (next[field.id] === undefined) next[field.id] = false
      }

      for (const key of Object.keys(next)) {
        if (!currentIds.has(key)) delete next[key]
      }

      return next
    })
  }, [planFields])

  // `useWatch` en vez de `form.watch`: se suscribe sólo a este campo. `form.watch` en el
  // cuerpo del componente re-renderiza con cada cambio de cualquier campo del formulario.
  const watchCountryId = useWatch({ control: form.control, name: "countryId" })
  useEffect(() => {
    if (hydrated && !canCreatePayers) {
      router.replace("/dashboard")
    }
  }, [canCreatePayers, hydrated, router])

  useEffect(() => {
    if (watchCountryId) {
      setSelectedCountryId(watchCountryId)
      form.setValue("stateId", "")
    } else {
      setSelectedCountryId(null)
      form.setValue("stateId", "")
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchCountryId])

  const content = SOURCE_PAGE_CONTENT[source] ?? SOURCE_PAGE_CONTENT[PAYER_SOURCE.MANUAL]!
  const Icon = content.icon
  const isCatalogSource = source !== PAYER_SOURCE.MANUAL
  const isCatalogPreselected = isCatalogSource && Boolean(initialCatalogId)
  const catalogOptions = source === PAYER_SOURCE.CATALOG ? privateInsurances : []
  const selectOptions = catalogOptions.map((item) => ({ value: item.id, label: item.name }))

  const selectedCatalogItem = useMemo(
    () => catalogOptions.find((item) => item.id === selectedCatalogId),
    [catalogOptions, selectedCatalogId],
  )

  const catalogPreviewLogoUrl =
    isCatalogSource &&
    !catalogLogoDismissed &&
    selectedCatalogItem?.logoUrl?.trim()
      ? selectedCatalogItem.logoUrl.trim()
      : undefined

  const handleCatalogChange = (catalogId: string) => {
    const catalogItem = catalogOptions.find((item) => item.id === catalogId)
    setSelectedCatalogId(catalogId)
    setCatalogLogoDismissed(false)
    if (catalogItem) {
      form.setValue("name", catalogItem.name, { shouldValidate: true })
      form.setValue("externalId", "", { shouldValidate: true })
      form.setValue("logo", catalogItem.logoUrl?.trim() ?? "", { shouldValidate: true })
      form.clearErrors("logo")
    }
  }

  useEffect(() => {
    if (!isCatalogSource || catalogLogoDismissed) return
    const catalogLogo = selectedCatalogItem?.logoUrl?.trim() ?? ""
    if (!catalogLogo) return
    form.setValue("logo", catalogLogo, { shouldValidate: true })
    form.clearErrors("logo")
  }, [catalogLogoDismissed, form, isCatalogSource, selectedCatalogItem])

  // Rate handlers
  const activeRates = activeRatePlanId ? (planRates[activeRatePlanId] ?? []) : []
  const usedBillingCodeIds = activeRates.map((r) => r.billingCodeId)

  const handleAddRate = (planId: string) => { setActiveRatePlanId(planId); setEditingRate(null); setIsRateModalOpen(true) }
  const handleEditRate = (planId: string, entry: LocalInsurancePlanRate) => { setActiveRatePlanId(planId); setEditingRate(entry); setIsRateModalOpen(true) }
  const handleDeleteRate = (planId: string, entry: LocalInsurancePlanRate) => {
    setPlanRates((prev) => ({
      ...prev,
      [planId]: (prev[planId] ?? []).filter((r) => r._tempId !== entry._tempId),
    }))
  }
  const handleRateConfirm = (values: RateFormValues, billingCodeLabel: string, currencyLabel: string, billingModifier?: string) => {
    if (!activeRatePlanId) return

    if (editingRate) {
      setPlanRates((prev) => ({
        ...prev,
        [activeRatePlanId]: (prev[activeRatePlanId] ?? []).map((r) =>
          r._tempId === editingRate._tempId
            ? { ...r, ...values, billingCodeLabel, currencyLabel, billingModifier } as LocalInsurancePlanRate
            : r
        ),
      }))
    } else {
      setPlanRates((prev) => ({
        ...prev,
        [activeRatePlanId]: [
          ...(prev[activeRatePlanId] ?? []),
          {
            _tempId: crypto.randomUUID(),
            ...values,
            billingCodeLabel,
            currencyLabel,
            billingModifier,
          } as LocalInsurancePlanRate,
        ],
      }))
      setRatesErrorByPlan((prev) => ({ ...prev, [activeRatePlanId]: false }))
    }
    setIsRateModalOpen(false)
    setEditingRate(null)
  }

  const scrollToFirstError = (errors: FieldErrors<PayerFullFormValues>) => {
    const firstErrorKey = Object.keys(errors)[0] as keyof PayerFullFormValues | undefined
    if (!firstErrorKey) return

    const fieldContainer = document.querySelector(`[data-form-field="${firstErrorKey}"]`) as HTMLElement | null
    if (!fieldContainer) return

    fieldContainer.scrollIntoView({ behavior: "smooth", block: "center" })

    const focusable = fieldContainer.querySelector(
      "input, button, textarea, select, [tabindex]:not([tabindex='-1'])",
    ) as HTMLElement | null

    window.setTimeout(() => {
      focusable?.focus()
    }, 120)
  }

  const savePayer = form.handleSubmit(
    async (data) => {
      setSubmitError(null)
      const missingPlans = planFields.filter((field) => (planRates[field.id] ?? []).length === 0)
      if (missingPlans.length > 0) {
        setSubmitError("Add at least one rate to every insurance plan before creating the payer.")
        setRatesErrorByPlan((prev) => {
          const next = { ...prev }
          for (const field of planFields) {
            next[field.id] = (planRates[field.id] ?? []).length === 0
          }
          return next
        })
        window.setTimeout(() => {
          ratesSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
          const focusable = ratesSectionRef.current?.querySelector(
            "input, button, textarea, select, [tabindex]:not([tabindex='-1'])",
          ) as HTMLElement | null
          window.setTimeout(() => {
            focusable?.focus()
          }, 120)
        }, 100)
        return
      }

      if (isCatalogSource && !selectedCatalogId) return

      const payerPlans = data.payerPlans
        .map((plan, index) => {
          const ratesForPlan = planRates[planFields[index]?.id] ?? []
          return {
            planName: plan.planName.trim(),
            planTypeId: plan.insurancePlanTypeId || "",
            comments: "",
            payerRates: ratesForPlan.map((r) => ({
              billingCodeId: r.billingCodeId,
              amount: r.amount,
              submitAmount: r.submitAmount,
              intervalType: r.intervalType,
              currencyId: r.currencyId,
              alias: r.alias || undefined,
              startDate: r.startDate || undefined,
              endDate: r.endDate || undefined,
            })),
          }
        })
        .filter((plan) => plan.planName)

      const created = await create({
        name: data.name.trim(),
        source,
        ...(isCatalogSource && selectedCatalogId && { sourceReferenceId: selectedCatalogId }),
        logo: data.logo ?? "",
        phone: normalizePhone(data.phone),
        email: data.email,
        externalId: data.externalId ?? "",
        groupNumber: data.groupNumber ?? "",
        addressLine1: data.addressLine1 ?? "",
        addressLine2: data.addressLine2 ?? "",
        city: data.city ?? "",
        stateId: data.stateId ?? "",
        zipCode: data.zipCode,
        clearingHouseId: data.planTypeId,
        description: data.description ?? "",
        ...(payerPlans.length > 0 && { payerPlans }),
      })

      if (!created) return

      router.push("/my-company/billing/payers")
    },
    (errors) => {
      setGeneralExpanded(true)
      const firstErrorKey = Object.keys(errors)[0]
      const firstError = firstErrorKey ? errors[firstErrorKey as keyof PayerFullFormValues] : undefined
      setSubmitError(
        firstErrorKey === "planTypeId"
          ? "Claim.MD could not be selected from the clearing house catalog. Please reload and try again."
          : (firstError as { message?: string } | undefined)?.message ??
            "Some required information is missing or invalid. Review the highlighted fields.",
      )
      scrollToFirstError(errors)
    },
  )

  const handleSubmitForm = (e: FormEvent) => {
    setSubmitError(null)
    savePayer(e)
  }

  const handleAddPlan = () => {
    prependPlan({ planName: "", insurancePlanTypeId: "" })
  }

  const handleRemovePlan = (planIndex: number) => {
    if (planFields.length <= 1) return

    const removedPlanId = planFields[planIndex]?.id
    if (removedPlanId && activeRatePlanId === removedPlanId) {
      setIsRateModalOpen(false)
      setEditingRate(null)
      setActiveRatePlanId(null)
    }

    removePlan(planIndex)
  }

  const nameValue = useWatch({ control: form.control, name: "name" })
  const isCatalogDataPending = isCatalogSource && isLoadingCatalogs

  if (!hydrated || !canCreatePayers) {
    return null
  }

  return (
    <div className="min-h-screen bg-gray-50/50 p-4 pb-28 sm:p-6 sm:pb-28">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex items-center gap-4">
          <div className="rounded-xl border border-[#037ECC]/20 bg-gradient-to-br from-[#037ECC]/10 to-[#079CFB]/10 p-3">
            <Icon className="h-8 w-8 text-[#037ECC]" />
          </div>
          <div>
            <h1 className="bg-gradient-to-r from-[#037ECC] to-[#079CFB] bg-clip-text text-2xl font-bold sm:text-3xl text-transparent">
              {content.heading}
            </h1>
            <p className="mt-1 text-slate-600">{content.description}</p>
          </div>
        </div>

        <form onSubmit={handleSubmitForm}>
          {(submitError || createError) && (
            <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {submitError ?? createError}
            </div>
          )}
          <Card variant="elevated" padding="lg">
            {isCatalogDataPending ? (
              <div className="space-y-6">
                {!isCatalogPreselected && (
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-[52px] w-full rounded-2xl" />
                  </div>
                )}
                <div className="space-y-2">
                  <Skeleton className="h-4 w-10" />
                  <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
                    <Skeleton className="h-14 w-14 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-52" />
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Skeleton className="h-[52px] w-full rounded-2xl md:col-span-2" />
                  <Skeleton className="h-[52px] w-full rounded-2xl" />
                  <Skeleton className="h-[52px] w-full rounded-2xl" />
                  <Skeleton className="h-[52px] w-full rounded-2xl" />
                  <Skeleton className="h-[52px] w-full rounded-2xl" />
                  <Skeleton className="h-[52px] w-full rounded-2xl" />
                  <Skeleton className="h-[52px] w-full rounded-2xl" />
                  <Skeleton className="h-[52px] w-full rounded-2xl" />
                  <Skeleton className="h-[52px] w-full rounded-2xl md:col-span-2" />
                  <Skeleton className="h-24 w-full rounded-2xl md:col-span-2" />
                </div>
              </div>
            ) : (
              <div>
                {isCatalogSource && content.catalogLabel && !isCatalogPreselected && (
                  <div className="mb-6">
                    <FloatingSelect
                      label={content.catalogLabel}
                      value={selectedCatalogId}
                      onChange={handleCatalogChange}
                      options={selectOptions}
                      onBlur={() => undefined}
                      required
                      searchable
                    />
                    {!selectedCatalogId && (
                      <p role="status" className="mt-2 text-sm text-slate-500">
                        Select an insurance to continue.
                      </p>
                    )}
                  </div>
                )}

                {/* General Information — collapsible */}
                <button
                  type="button"
                  onClick={() => setGeneralExpanded(!generalExpanded)}
                  className="w-full flex items-center justify-between mb-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-50 rounded-lg">
                      <Building2 className="w-5 h-5 text-blue-700" />
                    </div>
                    <div className="text-left">
                      <h3 className="text-base font-semibold text-gray-900">General Information</h3>
                      <p className="text-sm text-gray-500">Payer contact and address details</p>
                    </div>
                  </div>
                  <ChevronDown className={cn("w-5 h-5 text-slate-400 transition-transform", generalExpanded && "rotate-180")} />
                </button>
                {generalExpanded && (
                  <PayerBaseForm
                    form={form}
                    countries={countries}
                    states={states}
                    isLoadingCountries={isLoadingCountries}
                    isLoadingStates={isLoadingStates}
                    clearingHouses={clearingHouses}
                    isLoadingClearingHouses={isLoadingCatalogs}
                    existingLogoUrl={catalogPreviewLogoUrl}
                    existingLogoTitle={catalogPreviewLogoUrl ? "Catalog logo" : undefined}
                    existingLogoHint={
                      catalogPreviewLogoUrl
                        ? "From catalog — replace with your own file or remove below"
                        : undefined
                    }
                    onLogoClear={() => setCatalogLogoDismissed(true)}
                  />
                )}
              </div>
            )}
          </Card>

          <div className="mt-4 space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAddPlan}
                className="h-10 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"
              >
                New Plan
              </button>
            </div>
            {planFields.map((planField, planIndex) => (
              <Card key={planField.id} variant="elevated" padding="lg">
                <PlanSection
                  form={form}
                  planIndex={planIndex}
                  rates={planRates[planField.id] ?? []}
                  onAddRate={() => handleAddRate(planField.id)}
                  onEditRate={(entry) => handleEditRate(planField.id, entry)}
                  onDeleteRate={(entry) => handleDeleteRate(planField.id, entry)}
                  onRemovePlan={() => handleRemovePlan(planIndex)}
                  canRemovePlan={planFields.length > 1}
                  planTypes={planTypes}
                  isLoadingPlanTypes={isLoadingPlanTypes}
                  defaultExpanded
                  ratesSectionRef={planIndex === 0 ? ratesSectionRef : undefined}
                  ratesError={ratesErrorByPlan[planField.id] ?? false}
                />
              </Card>
            ))}
          </div>

          <FormBottomBar
            isSubmitting={isLoading}
            onCancel={() => router.push("/my-company/billing/payers")}
            cancelText="Back"
            submitText="Create payer"
            disabled={
              isLoadingCatalogs ||
              !claimMdClearingHouse ||
              isCatalogDataPending ||
              !nameValue?.trim() ||
              (isCatalogSource && !selectedCatalogId)
            }
          />
          {!isLoadingCatalogs && !claimMdClearingHouse && (
            <p className="mt-2 text-right text-sm text-red-600">
              Claim.MD is missing from the clearing house catalog, so the payer cannot be submitted.
            </p>
          )}
        </form>

        <RateModal
          open={isRateModalOpen}
          onClose={() => { setIsRateModalOpen(false); setEditingRate(null) }}
          onConfirm={handleRateConfirm}
          planLabel={activeRatePlanId ? `Plan ${planFields.findIndex((p) => p.id === activeRatePlanId) + 1}` : undefined}
          editingRate={editingRate}
          billingCodes={catalogBillingCodes}
          usedBillingCodeIds={usedBillingCodeIds}
          currencies={currencies}
          isLoadingBillingCodes={isLoadingBillingCodes}
          isLoadingCurrencies={isLoadingCurrencies}
        />
      </div>
    </div>
  )
}
