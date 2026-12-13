import type { User } from "@/lib/types/auth.types"

/** MemberUserType "Administration" del catálogo de backend */
export const ADMINISTRATION_MEMBER_USER_TYPE_ID = "2f7af3a7-7080-40cb-9792-4676f1ebb01a"

/**
 * Quién puede ver la vista Company del dashboard (SCRUM-311 puntos 10 y 12),
 * con la misma regla que aplica backend: rol `SuperAdmin` o tipo de miembro
 * Administration. Los roles `Admin`/`Administrator` por sí solos no alcanzan,
 * ni los permisos de módulos de Company Configuration.
 */
export function canViewCompanyScope(user: Pick<User, "role" | "memberUserTypes"> | null | undefined): boolean {
  if (!user) return false
  const role = typeof user.role === "string" ? user.role.replace(/[\s_-]/g, "").toLowerCase() : ""
  if (role === "superadmin") return true
  return Array.isArray(user.memberUserTypes) && user.memberUserTypes.includes(ADMINISTRATION_MEMBER_USER_TYPE_ID)
}
