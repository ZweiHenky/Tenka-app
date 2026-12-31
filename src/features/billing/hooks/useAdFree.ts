import { useCallback, useEffect, useRef, useState } from "react"
import { AppState, Platform } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { onlineManager, useQuery, useQueryClient } from "@tanstack/react-query"
import { adFreeApi, adFreeKey, type AdFreeOutcome, type AdFreeState } from "../ad-free"
import { adFreeStoreClient } from "@/infrastructure/billing/revenueCatNative"
import { BillingPackageResolutionError } from "@/infrastructure/billing/revenueCatPackage"
import { RevenueCatRuntimeError } from "@/infrastructure/billing/revenueCatRuntime"
import { PURCHASES_ERROR_CODE } from "react-native-purchases"
import { isPurchaseCancellation } from "@/infrastructure/billing/purchaseCancellation"
import { nativePresentation, NativePresentationBusyError } from "@/shared/utils/native-presentation"

export interface AdFreeOperationResult { outcome: AdFreeOutcome; reportPending?: boolean; emptyRestore?: boolean }
const retryDelays = [10_000, 30_000, 60_000, 120_000]

export function useAdFree(userId?: string, enabled = true) {
  const client = useQueryClient()
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [recoveredKey, setRecoveredKey] = useState<string | null>(null)
  const storageKey = `ad-free-operation:${userId ?? "anonymous"}`
  const recovering = enabled && !!userId && recoveredKey !== storageKey
  const [unsentKey, setUnsentKey] = useState<string | null>(null)
  const [delayedKey, setDelayedKey] = useState<string | null>(null)
  const delayed = delayedKey === storageKey
  const unsent = unsentKey === storageKey
  const query = useQuery({
    queryKey: adFreeKey(userId), queryFn: adFreeApi.state, enabled: !!userId && enabled,
    staleTime: 15_000,
    refetchInterval: (q) => q.state.data?.activeAttempt || q.state.data?.verificationBlocked
      ? delayed ? 60_000 : 10_000 : q.state.data?.management?.code === "PLAN_1" ? 60_000 : false,
  })
  const pending = !!(unsent || query.data?.activeAttempt || query.data?.verificationBlocked)
  const planCode = query.data?.management?.code
  const lastPlan = useRef({ userId, planCode })
  useEffect(() => {
    const previous = lastPlan.current
    lastPlan.current = { userId, planCode }
    if (!planCode || previous.userId !== userId || previous.planCode === planCode || !previous.planCode) return
    void Promise.all([
      client.invalidateQueries({ queryKey: ["leagues"] }),
      client.invalidateQueries({ queryKey: ["account-quota"] }),
      client.invalidateQueries({ queryKey: ["divisions"] }),
      client.invalidateQueries({ queryKey: ["division"] }),
    ])
  }, [client, userId, planCode])

  const applyState = useCallback(async (state?: AdFreeState) => {
    const queryKey = adFreeKey(userId)
    if (!state) {
      void client.invalidateQueries({ queryKey })
      return
    }
    await client.cancelQueries({ queryKey })
    client.setQueryData(queryKey, state)
  }, [client, userId])

  // Replay only the saved report. A missing outcome never means the user canceled.
  const recover = useCallback(async (syncIfEmpty: boolean, disposed: () => boolean) => {
    const saved = await AsyncStorage.getItem(storageKey)
    if (disposed() || busyRef.current) return false
    const operation = saved ? JSON.parse(saved) as { attemptId: string; outcome?: AdFreeOutcome } : null
    if (!operation?.attemptId && !syncIfEmpty) return true
    const response = operation?.attemptId && operation.outcome
      ? await adFreeApi.outcome(operation.attemptId, operation.outcome)
      : await adFreeApi.sync()
    if (disposed()) return false
    if (saved) await AsyncStorage.removeItem(storageKey)
    await applyState(response.state)
    return true
  }, [applyState, storageKey])

  useEffect(() => {
    let disposed = false
    if (!userId || !enabled) return
    void recover(false, () => disposed)
      .then((done) => { if (done && !disposed) setUnsentKey(null) })
      .catch(() => { if (!disposed) setUnsentKey(storageKey) })
      .finally(() => { if (!disposed) setRecoveredKey(storageKey) })
    return () => { disposed = true }
  }, [enabled, storageKey, userId, recover])

  useEffect(() => {
    if (!userId || !enabled || !pending || busy || recovering) return
    let disposed = false
    let running = false
    let count = 0
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      if (count >= retryDelays.length) { setDelayedKey(storageKey); return }
      timer = setTimeout(() => { void retry() }, retryDelays[count])
    }
    const retry = async () => {
      if (disposed || running || busyRef.current || AppState.currentState === "background" || !onlineManager.isOnline()) return
      clearTimeout(timer)
      running = true
      count++
      try {
        const done = await recover(true, () => disposed)
        if (done && !disposed) setUnsentKey(null)
      }
      catch { /* Keep the saved outcome for the next attempt. */ }
      finally {
        running = false
        if (!disposed) schedule()
      }
    }
    const foreground = AppState.addEventListener("change", (state) => { if (state === "active") void retry() })
    const reconnect = onlineManager.subscribe((online) => { if (online) void retry() })
    schedule()
    return () => {
      disposed = true
      clearTimeout(timer)
      foreground.remove()
      reconnect()
      setDelayedKey(null)
    }
  }, [userId, enabled, pending, busy, recovering, recover, storageKey])

  const run = async (kind: "PURCHASE" | "RESTORE"): Promise<AdFreeOperationResult | undefined> => {
    if (!enabled || !userId || busyRef.current || recovering || pending) return
    if (kind === "PURCHASE" && planCode === "PLAN_1") return
    if (Platform.OS !== "ios" && Platform.OS !== "android") throw new Error("Usa la app de iOS o Android")
    const presentation = nativePresentation.acquire("purchase")
    if (!presentation) throw new NativePresentationBusyError()
    busyRef.current = true
    setBusy(true)
    try {
      const store = Platform.OS === "ios" ? "APPLE" : "GOOGLE"
      const key = `adfree-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
      const attempt = await adFreeApi.start(store, kind, key)
      if (!attempt.openStore) { await applyState((await adFreeApi.sync()).state); return }
      try { await AsyncStorage.setItem(storageKey, JSON.stringify({ attemptId: attempt.attemptId })) }
      catch (error) { await adFreeApi.outcome(attempt.attemptId, "NOT_OPENED"); throw error }
      let outcome: AdFreeOutcome = "SUCCESS"
      try {
        if (kind === "PURCHASE") await adFreeStoreClient.purchase(attempt.billingAccountId, attempt.selection)
        else await adFreeStoreClient.restore(attempt.billingAccountId)
      } catch (error) {
        const storeError = error as { userCancelled?: boolean; code?: string }
        outcome = isPurchaseCancellation(error) ? "CANCELED" : storeError.code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR ? "PENDING"
          : error instanceof BillingPackageResolutionError || (error instanceof RevenueCatRuntimeError && error.code !== "PURCHASE_CONFIRMED_IDENTITY_CHANGED")
            ? "NOT_OPENED" : "AMBIGUOUS"
      }
      presentation.releaseAfterDismissal()
      try {
        await AsyncStorage.setItem(storageKey, JSON.stringify({ attemptId: attempt.attemptId, outcome }))
        const { state } = await adFreeApi.outcome(attempt.attemptId, outcome)
        await applyState(state)
        await AsyncStorage.removeItem(storageKey)
        if (kind === "RESTORE" && outcome === "SUCCESS" && state?.management?.code === "FREE"
          && !state.activeAttempt && !state.verificationBlocked) return { outcome, emptyRestore: true }
      } catch {
        setUnsentKey(storageKey)
        return { outcome, reportPending: true }
      }
      return { outcome }
    } finally {
      presentation.releaseAfterDismissal()
      busyRef.current = false
      setBusy(false)
      // Background refetches must not keep the store action's spinner or presentation lock alive.
      void client.invalidateQueries({ queryKey: adFreeKey(userId) }).catch(() => {})
    }
  }
  return { ...query, busy: busy || recovering, pending, delayed, purchase: () => run("PURCHASE"), restore: () => run("RESTORE") }
}
