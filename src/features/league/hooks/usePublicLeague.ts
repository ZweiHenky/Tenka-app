import { useCallback } from "react"
import { useFocusEffect } from "expo-router"
import { useLeague } from "./useLeagues"

/** Public detail must revalidate even when another screen left a fresh empty cache entry. */
export function usePublicLeague(id: string) {
  const query = useLeague(id)
  const refetch = query.refetch
  useFocusEffect(useCallback(() => {
    if (id) void refetch({ cancelRefetch: false })
  }, [id, refetch]))
  return query
}
