import type { Appointment, AppointmentFormData } from "@/lib/types/appointment.types"
import { createEmptySupervisionForm } from "./appointment-api.mapper"

export interface AppointmentEditContext {
  locked: boolean
  hasNote: boolean
  hasData: boolean
  hasAssessment?: boolean
  confirmationToken: string
}

export const APPOINTMENT_NOTE_LOCKED_MESSAGE = "No puedes editar esta cita porque su nota está bloqueada"

export function clinicalChangeKey(original: Pick<Appointment, "clientId" | "billingCodeId">, next: Pick<AppointmentFormData, "clientId" | "billingCodeId">): string {
  if (next.clientId !== original.clientId) return `client:${next.clientId}`
  if (next.billingCodeId !== (original.billingCodeId ?? "")) return `billingCode:${next.billingCodeId}`
  return ""
}

export function hasClinicalRecords(context: AppointmentEditContext): boolean {
  return context.hasNote || context.hasData || !!context.hasAssessment
}

export function clinicalChangeMessage(context: AppointmentEditContext, clientChanged: boolean, codeLabel: string): string {
  const records = [context.hasNote && "la nota", context.hasAssessment && "la evaluación", context.hasData && "los datos recolectados"].filter(Boolean)
  const names = records.length > 1 ? `${records.slice(0, -1).join(", ")} y ${records.at(-1)}` : records[0]
  const action = clientChanged
    ? "Cambiar el cliente limpiará los demás campos de la cita."
    : `Cambiar o eliminar el Billing Code ${codeLabel} cambiará el tipo de nota.`
  return `${action} Al guardar, se eliminará${records.length > 1 || context.hasData ? "n" : ""} ${names} de esta cita. ¿Deseas continuar?`
}

export function resetForClient(clientId: string): AppointmentFormData {
  return {
    eventType: "session_note", clientId, placeOfServiceAddressId: "", date: "", startTime: "", endTime: "",
    billingCodeId: "", priorAuthorizationId: "", approvedPriorAuthorizationBillingCodeId: "", validatedUnits: null,
    addSupervision: false, supervision: createEmptySupervisionForm(),
  }
}
