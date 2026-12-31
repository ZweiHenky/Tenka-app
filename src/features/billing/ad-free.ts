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
  verificationBlockedReason?: string | null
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

export function adFreeVerificationMessage(reason?: string | null): string {
  switch (reason) {
    case "IDENTITY_OR_ENVIRONMENT":
    case "OWNERSHIP_OR_ENVIRONMENT":
      return "No pudimos asociar la compra a tu cuenta. Contacta a soporte sin volver a pagar."
    case "PAYMENT_PENDING":
      return "La tienda aún no ha aprobado el pago. Actualizaremos tu plan cuando lo confirme."
    case "UNKNOWN_PRODUCT":
      return "No pudimos confirmar el producto comprado. Contacta a soporte sin volver a pagar."
    case "UNVERIFIED_ACCESS":
      return "Esperamos la confirmación de la tienda. Tu plan se actualizará automáticamente."
    case "MULTIPLE_SUBSCRIPTIONS":
      return "Encontramos más de una suscripción activa. Contacta a soporte para revisar cuál corresponde a tu plan."
    default:
      return "Actualizaremos tu plan automáticamente. Puedes salir de esta pantalla."
  }
}

interface Envelope<T> { success: boolean; data?: T }
function required<T>(response: { data: Envelope<T> }): T {
  if (!response.data.success || !response.data.data) throw new Error("No se pudo consultar la suscripción")
  return response.data.data
}
export const adFreeApi = {
  state: () => api.get<Envelope<AdFreeState>>("/api/billing/ad-free", { timeout: 15_000 }).then(required),
  select: (input: { leagueId: string; freeDivisionIds: string[]; expectedVersion: number }) =>
    api.put<Envelope<AdFreeState>>("/api/billing/ad-free/selection", input).then(required),
  start: (store: "APPLE" | "GOOGLE", kind: "PURCHASE" | "RESTORE", key: string) =>
    api.post<Envelope<{ attemptId: string; billingAccountId: string; openStore: boolean; selection: BillingPackageSelection }>>(
      "/api/billing/ad-free/attempts", { store, kind }, { headers: { "Idempotency-Key": key }, timeout: 15_000 },
    ).then(required),
  outcome: (id: string, outcome: AdFreeOutcome) => api.post<Envelope<{ verification: string; state: AdFreeState }>>(
    `/api/billing/ad-free/attempts/${encodeURIComponent(id)}/outcome`, { outcome }, { timeout: 15_000 },
  ).then(required),
  sync: () => api.post<Envelope<{ verification: string; state: AdFreeState }>>("/api/billing/ad-free/sync", undefined, { timeout: 15_000 }).then(required),
}

// A cached affirmative response cannot outlive its server-issued deadline.
export function adsAreSuppressed(coverage: AdCoverage | undefined, now = Date.now()): boolean {
  return coverage?.adsSuppressed === true && !!coverage.validUntil && Date.parse(coverage.validUntil) > now
}
