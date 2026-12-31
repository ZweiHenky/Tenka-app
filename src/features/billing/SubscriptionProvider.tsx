import { createContext, useContext, useEffect, type ReactNode } from "react"
import { authClient } from "@/infrastructure/auth/client"
import { useAccountQuota } from "@/features/users/hooks/useAccountQuota"
import { useAdFree } from "./hooks/useAdFree"
import { useBillingState } from "./hooks/useBilling"

const SubscriptionContext = createContext<ReturnType<typeof useAdFree> | null>(null)

// Keep a single checkout and recovery process alive across screen changes.
export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending } = authClient.useSession()
  const user = session?.user as { id: string; rol?: string } | undefined
  // Observe the existing account and bootstrap queries without starting extra requests.
  const quota = useAccountQuota(user?.id, false)
  const billing = useBillingState(user?.id, false)
  const role = quota.data?.role ?? billing.data?.role ?? user?.rol
  const subscription = useAdFree(user?.id, !isPending && role === "LIGA")
  const { refetch, data } = subscription
  const accountReady = !!billing.data?.revenueCatAppUserId
  const missingAccount = !!data && !data.billingAccountId
  useEffect(() => {
    if (!isPending && role === "LIGA" && accountReady && missingAccount) void refetch()
  }, [isPending, role, accountReady, missingAccount, refetch])
  return <SubscriptionContext.Provider value={subscription}>{children}</SubscriptionContext.Provider>
}

export function useSubscription() {
  const value = useContext(SubscriptionContext)
  if (!value) throw new Error("Falta el proveedor de suscripciones")
  return value
}
