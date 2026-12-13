/** Pestañas de la ficha de un miembro del staff (propia o de `/users`) */
export type ManagerTab = "general" | "credentials" | "documents"

/**
 * Pestaña con la que abre la ficha. El dashboard enlaza directo a la credencial
 * vencida o a los documentos pendientes con `?tab=` (SCRUM-311 puntos 7 y 9).
 */
export function initialManagerTab(value: string | null): ManagerTab {
  return value === "credentials" || value === "documents" ? value : "general"
}
