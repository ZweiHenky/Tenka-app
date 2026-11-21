import { useEffect, useRef, useState } from "react"
import { Platform } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { adFreeApi, adFreeKey, type AdFreeOutcome } from "../ad-free"
import { adFreeStoreClient } from "@/infrastructure/billing/revenueCatNative"
import { BillingPackageResolutionError } from "@/infrastructure/billing/revenueCatPackage"
import { RevenueCatRuntimeError } from "@/infrastructure/billing/revenueCatRuntime"
import { PURCHASES_ERROR_CODE } from "react-native-purchases"

export function useAdFree(userId?: string, enabled = true) {
  const client = useQueryClient()
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [recoveredKey, setRecoveredKey] = useState<string | null>(null)
  const storageKey = `ad-free-operation:${userId ?? "anonymous"}`
  const recovering = enabled && !!userId && recoveredKey !== storageKey
  const query = useQuery({
    queryKey: adFreeKey(userId), queryFn: adFreeApi.state, enabled: !!userId && enabled,
    staleTime: 15_000,
    refetchInterval: (q) => q.state.data?.activeAttempt ? 10_000 : q.state.data?.management?.code === "PLAN_1" ? 60_000 : false,
  })
  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: adFreeKey(userId) }),
      client.invalidateQueries({ queryKey: ["leagues"] }),
      client.invalidateQueries({ queryKey: ["account-quota"] }),
      client.invalidateQueries({ queryKey: ["divisions"] }),
      client.invalidateQueries({ queryKey: ["division"] }),
    ])
  }

  useEffect(() => {
    let disposed = false
    if (!userId || !enabled) return
    void (async () => {
      try {
        const saved = await AsyncStorage.getItem(storageKey)
        if (!saved) return
        const operation = JSON.parse(saved) as { attemptId: string; outcome?: AdFreeOutcome }
        if (!operation.attemptId) return
        // Recovery never opens the store. A missing outcome is deliberately ambiguous.
        if (operation.outcome) await adFreeApi.outcome(operation.attemptId, operation.outcome)
        else await adFreeApi.sync()
        await AsyncStorage.removeItem(storageKey)
        if (!disposed) await client.invalidateQueries({ queryKey: adFreeKey(userId) })
      } catch {
        // Keep the durable marker, and leave the backend attempt recoverable via sync.
      } finally { if (!disposed) setRecoveredKey(storageKey) }
    })()
    return () => { disposed = true }
  }, [client, enabled, storageKey, userId])

  const run = async (kind: "PURCHASE" | "RESTORE") => {
    if (!userId || busyRef.current || recovering || query.data?.activeAttempt) return
    if (Platform.OS !== "ios" && Platform.OS !== "android") throw new Error("Usa la app de iOS o Android")
    busyRef.current = true
    setBusy(true)
    try {
      const store = Platform.OS === "ios" ? "APPLE" : "GOOGLE"
      const key = `adfree-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
      const attempt = await adFreeApi.start(store, kind, key)
      if (!attempt.openStore) { await adFreeApi.sync(); return }
      try { await AsyncStorage.setItem(storageKey, JSON.stringify({ attemptId: attempt.attemptId })) }
      catch (error) { await adFreeApi.outcome(attempt.attemptId, "NOT_OPENED"); throw error }
      let outcome: AdFreeOutcome = "SUCCESS"
      try {
        if (kind === "PURCHASE") await adFreeStoreClient.purchase(attempt.billingAccountId, attempt.selection)
        else await adFreeStoreClient.restore(attempt.billingAccountId)
      } catch (error) {
        const storeError = error as { userCancelled?: boolean; code?: string }
        outcome = storeError.userCancelled ? "CANCELED" : storeError.code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR ? "PENDING"
          : error instanceof BillingPackageResolutionError || (error instanceof RevenueCatRuntimeError && error.code !== "PURCHASE_CONFIRMED_IDENTITY_CHANGED")
            ? "NOT_OPENED" : "AMBIGUOUS"
      }
      await AsyncStorage.setItem(storageKey, JSON.stringify({ attemptId: attempt.attemptId, outcome }))
      await adFreeApi.outcome(attempt.attemptId, outcome)
      await AsyncStorage.removeItem(storageKey)
    } finally {
      busyRef.current = false
      setBusy(false)
      await invalidate()
    }
  }
  const sync = async () => {
    if (busyRef.current || !userId) return
    busyRef.current = true
    setBusy(true)
    try {
      const saved = await AsyncStorage.getItem(storageKey)
      const operation = saved ? JSON.parse(saved) as { attemptId: string; outcome?: AdFreeOutcome } : null
      if (operation?.outcome) await adFreeApi.outcome(operation.attemptId, operation.outcome)
      else if (!operation && query.data?.activeAttempt?.status === "PREPARED") await adFreeApi.outcome(query.data.activeAttempt.id, "NOT_OPENED")
      else await adFreeApi.sync()
      await AsyncStorage.removeItem(storageKey)
    } finally { busyRef.current = false; setBusy(false); await invalidate() }
  }
  return { ...query, busy: busy || recovering, purchase: () => run("PURCHASE"), restore: () => run("RESTORE"), sync }
}
