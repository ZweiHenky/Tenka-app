import { useState } from "react"
import type { BillingActiveChangeOperation, BillingNextAction } from "@/features/billing/types"

export function useBillingChangeContinuation(input: {
  userId?: string
  operation?: BillingActiveChangeOperation | null
  nextAction?: BillingNextAction | null
  enabled: boolean
  busy: boolean
  blocked: boolean
}) {
  const [dismissed, setDismissed] = useState<string | null>(null)
  const key = input.userId && input.operation ? `${input.userId}:${input.operation.id}` : null
  const ready = input.enabled && !!key
    && input.operation?.timing === "TWO_STEP"
    && input.operation?.status === "SECOND_STEP_PENDING"
    && !input.operation.activeAttempt
    && input.operation.lastErrorCode !== "canonical_unsafe_ownership"
    && input.nextAction === "SCHEDULE_PERIOD_CHANGE"
  return {
    visible: ready && !input.busy && !input.blocked && dismissed !== key,
    dismiss: () => setDismissed(key),
  }
}
