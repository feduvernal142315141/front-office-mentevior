import type { AssessmentProviderFileInput } from "@/lib/types/assessment.types"

function normalize(value: string | undefined): string {
  return (value ?? "").trim().toLowerCase()
}

function providerFileKey(provider: AssessmentProviderFileInput): string {
  return [
    normalize(provider.providerSource),
    normalize(provider.type),
    normalize(provider.name),
    normalize(provider.contactIformation),
  ].join("|")
}

export function deduplicateAssessmentProviderFiles(
  providers: AssessmentProviderFileInput[],
): AssessmentProviderFileInput[] {
  const result: AssessmentProviderFileInput[] = []
  const indexByProviderId = new Map<string, number>()
  const indexByVisibleData = new Map<string, number>()

  for (const provider of providers) {
    const providerId = normalize(provider.providerOnFileId)
    if (providerId && indexByProviderId.has(providerId)) continue

    const visibleDataKey = providerFileKey(provider)
    const existingIndex = indexByVisibleData.get(visibleDataKey)
    if (existingIndex == null) {
      const nextIndex = result.push(provider) - 1
      indexByVisibleData.set(visibleDataKey, nextIndex)
      if (providerId) indexByProviderId.set(providerId, nextIndex)
      continue
    }

    const existing = result[existingIndex]
    const existingProviderId = normalize(existing.providerOnFileId)
    if (!existingProviderId && providerId) {
      result[existingIndex] = provider
      indexByProviderId.set(providerId, existingIndex)
      continue
    }

    if (existingProviderId && providerId && existingProviderId !== providerId) {
      const nextIndex = result.push(provider) - 1
      indexByProviderId.set(providerId, nextIndex)
    }
  }

  return result
}
