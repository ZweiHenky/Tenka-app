import type { UserRole } from "@/domain/interfaces/user"

export type BillingEnvironment = "PREVIEW" | "PRODUCTION"
export type BillingOperationalMode = "ENABLED" | "PURCHASES_PAUSED"

export interface BillingOperationalControl {
  environment: BillingEnvironment
  mode: BillingOperationalMode
  reason: string
  changedAt: string
  version: number
}

export interface UpdateBillingOperationalControlInput {
  mode: BillingOperationalMode
  reason: string
  expectedVersion: number
}

// El arranque solo vincula la identidad. El acceso lo determina el plan verificado.
export interface BillingState {
  role: UserRole
  revenueCatAppUserId: string | null
}
