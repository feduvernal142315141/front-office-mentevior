"use client"

import { useEffect, useState } from "react"
import { getUsers } from "@/lib/modules/users/services/users.service"
import type { MemberUserListItem } from "@/lib/types/user.types"
import { collectAllPages } from "@/lib/modules/data-collection-access/all-pages"

const PAGE_SIZE = 100

/**
 * Every company user from /member-users, all pages (useUsers({ pageSize: 100 }) stopped at the
 * first 100). The screens decide which ones to offer, as they did before.
 */
export function useAllMemberUsers() {
  const [users, setUsers] = useState<MemberUserListItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    let isActive = true
    collectAllPages<MemberUserListItem>(
      async (page, pageSize) => {
        const data = await getUsers({ page, pageSize, filters: undefined, orders: undefined })
        return { items: data.users, totalCount: data.totalCount }
      },
      { pageSize: PAGE_SIZE },
    )
      .then((list) => {
        if (isActive) setUsers(list)
      })
      .catch((err) => {
        if (isActive) setError(err instanceof Error ? err : new Error("Failed to fetch users"))
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })
    return () => {
      isActive = false
    }
  }, [])

  return { users, isLoading, error }
}
