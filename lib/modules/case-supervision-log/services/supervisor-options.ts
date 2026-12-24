import { getProvidersByClientId } from "@/lib/modules/providers/services/providers.service"
import { getUsers } from "@/lib/modules/users/services/users.service"

export interface SupervisorOption {
  value: string
  label: string
}

/** Professional types are independent of the user's permissions role. */
export async function getSupervisorOptions(clientId: string): Promise<SupervisorOption[]> {
  if (!clientId || clientId === "all") return []

  const providers = await getProvidersByClientId(clientId)
  const assigned = new Set(
    providers.filter((p) => p.userId && p.active && !p.terminated).map((p) => p.userId),
  )
  if (!assigned.size) return []

  const options: SupervisorOption[] = []
  const pageSize = 100
  for (let page = 0; ; page++) {
    const { users, totalCount } = await getUsers({ page, pageSize })
    for (const user of users) {
      if (
        assigned.has(user.id) && user.active && !user.terminated &&
        user.memberUserTypeNames?.some((name) => /^(BCBA|BCABA)$/i.test(name.trim()))
      ) {
        options.push({ value: user.id, label: user.fullName })
        assigned.delete(user.id)
      }
    }
    if (!assigned.size || !users.length || (page + 1) * pageSize >= totalCount) break
  }
  return options
}
