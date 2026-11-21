// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import type { BillingActiveChangeOperation } from "@/features/billing/types"
import { useBillingChangeContinuation } from "./useBillingChangeContinuation"

const variant = { variantId: "v", logicalProductId: "capacity_3", billingInterval: "MONTHLY" as const, capacity: 3, storeProductId: "product" }
const operation: BillingActiveChangeOperation = {
  id: "change-1", version: 2, status: "SECOND_STEP_PENDING", lastErrorCode: null,
  current: variant, firstStep: variant, target: { ...variant, billingInterval: "QUARTERLY" },
  direction: "UPGRADE", timing: "TWO_STEP", requiresRenewalSelection: false, activeAttempt: null,
}
type Input = Parameters<typeof useBillingChangeContinuation>[0]
const input: Input = { userId: "user-1", operation, nextAction: "SCHEDULE_PERIOD_CHANGE", enabled: true, busy: false, blocked: false }

describe("guided billing change continuation", () => {
  it("presents the next confirmation only after the first change is verified and native I/O finishes", () => {
    const { result, rerender } = renderHook((props: Input) => useBillingChangeContinuation(props), {
      initialProps: { ...input, operation: { ...operation, status: "FIRST_VERIFICATION_PENDING" } },
    })
    expect(result.current.visible).toBe(false)
    rerender({ ...input, busy: true })
    expect(result.current.visible).toBe(false)
    rerender(input)
    expect(result.current.visible).toBe(true)
  })

  it("does not reopen after Later, query refreshes, or a cancelled final purchase", () => {
    const { result, rerender } = renderHook((props: Input) => useBillingChangeContinuation(props), { initialProps: input })
    act(() => result.current.dismiss())
    rerender({ ...input, operation: { ...operation, version: 3 }, busy: true })
    rerender({ ...input, operation: { ...operation, version: 4 } })
    expect(result.current.visible).toBe(false)
    rerender({ ...input, operation: { ...operation, id: "change-2" } })
    expect(result.current.visible).toBe(true)
  })

  it.each([
    { enabled: false }, { blocked: true }, { nextAction: "WAIT_FOR_SCHEDULE_VERIFICATION" as const },
    { operation: { ...operation, status: "SCHEDULED" as const } },
    { operation: { ...operation, timing: "IMMEDIATE" as const } },
    { operation: { ...operation, timing: "DEFERRED" as const } },
    { operation: { ...operation, lastErrorCode: "canonical_unsafe_ownership" } },
    { operation: { ...operation, activeAttempt: { id: "attempt", version: 1, purpose: "PRODUCT_CHANGE_FINAL_STEP" as const, status: "VERIFICATION_PENDING" as const } } },
  ])("does not prompt while unavailable, ambiguous, or another modal is open: %j", (overrides) => {
    const { result } = renderHook(() => useBillingChangeContinuation({ ...input, ...overrides }))
    expect(result.current.visible).toBe(false)
  })
})
