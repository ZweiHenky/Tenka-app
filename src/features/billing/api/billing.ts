import { api } from "@/infrastructure/api/client"
import { withNetworkRetry } from "@/infrastructure/api/withNetworkRetry"
import type {
  BillingOperationalControl,
  BillingState,
  UpdateBillingOperationalControlInput,
} from "@/features/billing/types"

interface ApiResponse<T> {
  success: boolean
  data?: T
  message?: string
}

function idempotencyKey(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

export const billingApi = {
  getState: () =>
    api.get<ApiResponse<BillingState>>("/api/billing/state").then((response) => response.data.data!),
  bootstrap: () =>
    withNetworkRetry(() =>
      api.post<ApiResponse<BillingState>>("/api/billing/bootstrap").then((response) => response.data.data!)
    ),
  getOperationalControl: () =>
    api.get<ApiResponse<BillingOperationalControl>>("/api/billing/admin/operational-control")
      .then((response) => response.data.data!),
  updateOperationalControl: (input: UpdateBillingOperationalControlInput) => {
    const key = idempotencyKey("operational-control")
    return withNetworkRetry(() =>
      api.put<ApiResponse<BillingOperationalControl>>(
        "/api/billing/admin/operational-control",
        input,
        { headers: { "Idempotency-Key": key } },
      ).then((response) => response.data.data!)
    )
  },
}
