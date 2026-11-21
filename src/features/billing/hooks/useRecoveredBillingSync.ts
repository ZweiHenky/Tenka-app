import { useEffect, useRef } from "react"

export function useRecoveredBillingSync(input: {
  userId: string | null | undefined
  enabled: boolean
  attemptId: string | null
  scheduledOperationId?: string | null
  scheduledAt?: string | null
  sync: (attemptId?: string) => Promise<unknown>
}) {
  const attempted = useRef(new Set<string>())
  const { userId, enabled, attemptId, scheduledOperationId, scheduledAt, sync } = input
  const key = enabled && userId
    ? attemptId ? `${userId}:attempt:${attemptId}`
      : scheduledOperationId ? `${userId}:scheduled:${scheduledOperationId}` : null
    : null
  useEffect(() => {
    if (!key || attempted.current.has(key)) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const run = () => {
      if (attempted.current.has(key)) return
      attempted.current.add(key)
      void sync(attemptId ?? undefined).catch(() => {
        // Keep the key consumed even for 429/transport errors. The durable worker
        // retries with backoff; rerenders and query invalidations are not retries.
      })
    }
    const schedule = () => {
      const remaining = !attemptId && scheduledAt ? Date.parse(scheduledAt) - Date.now() : 0
      if (Number.isFinite(remaining) && remaining > 0) {
        timer = setTimeout(schedule, Math.min(remaining, 2_147_483_647))
      } else run()
    }
    schedule()
    return () => { if (timer) clearTimeout(timer) }
  }, [key, attemptId, scheduledAt, sync])
}
