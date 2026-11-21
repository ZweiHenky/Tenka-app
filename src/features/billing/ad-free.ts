import { api } from "@/infrastructure/api/client"
import type { BillingPackageSelection } from "@/infrastructure/billing/revenueCatPackage"

export interface AdCoverage { adsSuppressed: boolean; validUntil: string | null }
export type AdFreeOutcome = "SUCCESS" | "CANCELED" | "PENDING" | "AMBIGUOUS" | "NOT_OPENED"
export interface AdFreeState {
  management?: LeagueManagementPlan
  enabled: boolean
  billingAccountId: string | null
  coverage?: AdCoverage
  store: "APPLE" | "GOOGLE" | null
  willRenew: boolean | null
  verificationBlocked: boolean
  purchasesEnabled: boolean
  activeAttempt?: { id: string; kind: "PURCHASE" | "RESTORE"; store: "APPLE" | "GOOGLE"; status: string } | null
  catalog?: { version: string; planCode?: "PLAN_1"; entitlement: string; billingInterval: "MONTHLY"; products: Record<"APPLE" | "GOOGLE", BillingPackageSelection> }
}
export interface LeagueManagementPlan {
  code: "FREE" | "PLAN_1"
  selectedLeagueId: string | null
  freeDivisionIds: string[]
  selectionVersion: number
  selectionRequired: boolean
  paidUntil: string | null
  leagues: { id: string; nombre: string; divisiones: { id: string; nombre: string }[] }[]
}
export const adFreeKey = (userId?: string) => ["billing", "ad-free", userId ?? "anonymous"] as const
interface Envelope<T> { success: boolean; data?: T }
function required<T>(response: { data: Envelope<T> }): T {
  if (!response.data.success || !response.data.data) throw new Error("No se pudo consultar la suscripción")
  return response.data.data
}
export const adFreeApi = {
  state: () => api.get<Envelope<AdFreeState>>("/api/billing/ad-free").then(required),
  select: (input: { leagueId: string; freeDivisionIds: string[]; expectedVersion: number }) =>
    api.put<Envelope<AdFreeState>>("/api/billing/ad-free/selection", input).then(required),
  start: (store: "APPLE" | "GOOGLE", kind: "PURCHASE" | "RESTORE", key: string) =>
    api.post<Envelope<{ attemptId: string; billingAccountId: string; openStore: boolean; selection: BillingPackageSelection }>>(
      "/api/billing/ad-free/attempts", { store, kind }, { headers: { "Idempotency-Key": key } },
    ).then(required),
  outcome: (id: string, outcome: AdFreeOutcome) => api.post<Envelope<{ verification: string; state: AdFreeState }>>(
    `/api/billing/ad-free/attempts/${encodeURIComponent(id)}/outcome`, { outcome },
  ).then(required),
  sync: () => api.post<Envelope<{ verification: string; state: AdFreeState }>>("/api/billing/ad-free/sync").then(required),
}

// A cached affirmative response cannot outlive its server-issued deadline.
export function adsAreSuppressed(coverage: AdCoverage | undefined, now = Date.now()): boolean {
  return coverage?.adsSuppressed === true && !!coverage.validUntil && Date.parse(coverage.validUntil) > now
}
