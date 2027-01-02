import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { UserRole } from "@/domain/interfaces/user"
import { billingApi } from "@/features/billing/api/billing"
import { billingKeys } from "@/features/billing/hooks/queryKeys"

export function useBillingState(userId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: billingKeys.state(userId ?? "anonymous"),
    queryFn: billingApi.getState,
    enabled: enabled && !!userId,
    staleTime: 30_000,
  })
}

export function useBillingOperationalControl(
  userId: string | null | undefined,
  role: UserRole | null | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: billingKeys.operationalControl(userId ?? "anonymous"),
    queryFn: billingApi.getOperationalControl,
    enabled: enabled && !!userId && role === "ADMINISTRADOR",
    staleTime: 30_000,
  })
}

export function useUpdateBillingOperationalControl(userId: string | null | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: billingApi.updateOperationalControl,
    onSuccess: (control) => {
      if (userId) queryClient.setQueryData(billingKeys.operationalControl(userId), control)
    },
  })
}

export function useBootstrapBillingAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (_userId: string) => billingApi.bootstrap(),
    onSuccess: (state, userId) => queryClient.setQueryData(billingKeys.state(userId), state),
  })
}
