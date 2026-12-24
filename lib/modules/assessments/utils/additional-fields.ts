import type { AssessmentAdditionalFields, AssessmentAdditionalSection } from "@/lib/types/assessment.types"

export const ADDITIONAL_SECTIONS: AssessmentAdditionalSection[] = ["preventiveAndAntecedentStrategies", "consequenceBasedStrategies", "coordinationOfCare", "familyCaregiverTraining", "generalizationTraining", "serviceFadingTransitionPlan", "crisisProcedures", "dischargePlanCriteria"]
export const ADDITIONAL_SECTION_BY_KEY: Record<string, AssessmentAdditionalSection> = {
  showPreventiveAndAntecedentStrategies: "preventiveAndAntecedentStrategies",
  showConsequenceBasedStrategies: "consequenceBasedStrategies",
  coordinationCare: "coordinationOfCare",
  caregiverTraining: "familyCaregiverTraining",
  generalizationTraining: "generalizationTraining",
  fadingTransitionPlan: "serviceFadingTransitionPlan",
  crisisProcedures: "crisisProcedures",
  dischargeCriteria: "dischargePlanCriteria",
}

export function normalizeAdditionalFields(value: unknown, copy = false): AssessmentAdditionalFields {
  const raw = (value ?? {}) as Record<string, unknown>
  return Object.fromEntries(ADDITIONAL_SECTIONS.map(section => [
    section,
    (Array.isArray(raw[section]) ? raw[section] : []).map((field, index) => {
      const row = (field ?? {}) as Record<string, unknown>
      return {
        id: !copy && typeof row.id === "string" ? row.id : null,
        ...(typeof row.clientKey === "string" ? { clientKey: row.clientKey } : {}),
        title: typeof row.title === "string" ? row.title : "",
        content: typeof row.content === "string" ? row.content : "",
        sortOrder: index,
      }
    }),
  ])) as AssessmentAdditionalFields
}

export function additionalFieldsPayload(value: AssessmentAdditionalFields): AssessmentAdditionalFields {
  return Object.fromEntries(ADDITIONAL_SECTIONS.map(section => [section, value[section].map((field, index) => ({
    id: field.id, title: field.title.trim(), content: field.content, sortOrder: index,
  }))])) as AssessmentAdditionalFields
}
