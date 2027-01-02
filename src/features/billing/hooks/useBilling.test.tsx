// @vitest-environment jsdom
import type { ReactNode } from "react"
import { act, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { billingKeys } from "./queryKeys"
import {
  useBillingOperationalControl,
  useBillingState,
  useBootstrapBillingAccount,
  useUpdateBillingOperationalControl,
} from "./useBilling"

const mocks = vi.hoisted(() => ({
  bootstrap: vi.fn(),
  getOperationalControl: vi.fn(),
  getState: vi.fn(),
  updateOperationalControl: vi.fn(),
}))

vi.mock("@/features/billing/api/billing", () => ({ billingApi: mocks }))

function setup() {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { client, wrapper }
}

describe("billing hooks", () => {
  beforeEach(() => vi.clearAllMocks())

  it("does not request state without an authenticated user", () => {
    const { wrapper } = setup()
    const { result } = renderHook(() => useBillingState(null), { wrapper })

    expect(result.current.fetchStatus).toBe("idle")
    expect(mocks.getState).not.toHaveBeenCalled()
  })

  it("stores billing state in the authenticated user's cache entry", async () => {
    const state = { role: "LIGA", revenueCatAppUserId: "billing-1", purchasesEnabled: false }
    mocks.getState.mockResolvedValue(state)
    const { client, wrapper } = setup()
    const { result } = renderHook(() => useBillingState("user-1"), { wrapper })

    await waitFor(() => expect(result.current.data).toEqual(state))
    expect(client.getQueryData(billingKeys.state("user-1"))).toEqual(state)
    expect(client.getQueryData(billingKeys.state("user-2"))).toBeUndefined()
  })

  it.each(["CAPITAN", "LIGA"] as const)("does not request operational control for %s", (role) => {
    const { wrapper } = setup()
    const { result } = renderHook(() => useBillingOperationalControl("user-1", role), { wrapper })

    expect(result.current.fetchStatus).toBe("idle")
    expect(mocks.getOperationalControl).not.toHaveBeenCalled()
  })

  it("requests operational control for an administrator", async () => {
    const control = {
      environment: "PREVIEW", mode: "PURCHASES_PAUSED", reason: "Initial rollout pause",
      changedAt: "2026-10-02T20:00:00.000Z", version: 1,
    }
    mocks.getOperationalControl.mockResolvedValue(control)
    const { wrapper } = setup()
    const { result } = renderHook(
      () => useBillingOperationalControl("admin-1", "ADMINISTRADOR"),
      { wrapper },
    )

    await waitFor(() => expect(result.current.data).toEqual(control))
    expect(mocks.getOperationalControl).toHaveBeenCalledOnce()
  })

  it("stores an updated control only in the current administrator cache", async () => {
    const control = {
      environment: "PREVIEW", mode: "ENABLED", reason: "Closed Google Play sandbox test",
      changedAt: "2026-10-02T20:00:00.000Z", version: 2,
    }
    const input = { mode: "ENABLED" as const, reason: control.reason, expectedVersion: 1 }
    mocks.updateOperationalControl.mockResolvedValue(control)
    const { client, wrapper } = setup()
    const { result } = renderHook(() => useUpdateBillingOperationalControl("admin-1"), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(input)
    })

    expect(mocks.updateOperationalControl).toHaveBeenCalledWith(input, expect.anything())
    expect(client.getQueryData(billingKeys.operationalControl("admin-1"))).toEqual(control)
    expect(client.getQueryData(billingKeys.operationalControl("admin-2"))).toBeUndefined()
  })

  it("updates only the user's state after a manual bootstrap", async () => {
    const state = { role: "LIGA", revenueCatAppUserId: "billing-1", purchasesEnabled: false }
    mocks.bootstrap.mockResolvedValue(state)
    const { client, wrapper } = setup()
    const { result } = renderHook(() => useBootstrapBillingAccount(), { wrapper })

    expect(mocks.bootstrap).not.toHaveBeenCalled()
    await act(async () => {
      await result.current.mutateAsync("user-1")
    })

    expect(client.getQueryData(billingKeys.state("user-1"))).toEqual(state)
    expect(client.getQueryData(billingKeys.state("user-2"))).toBeUndefined()
  })
})
