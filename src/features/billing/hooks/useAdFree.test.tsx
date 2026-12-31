// @vitest-environment jsdom
import type { ReactNode } from "react"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { nativePresentation } from "@/shared/utils/native-presentation"
import { useAdFree } from "./useAdFree"
import { SubscriptionProvider, useSubscription } from "../SubscriptionProvider"
const mocks = vi.hoisted(() => ({
  state: vi.fn(), start: vi.fn(), outcome: vi.fn(), sync: vi.fn(), purchase: vi.fn(), restore: vi.fn(),
  getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(),
  platform: { OS: "android" },
  appState: { currentState: "active", addEventListener: vi.fn((_event: string, _callback: (state: string) => void) => ({ remove: vi.fn() })) },
}));
vi.mock("react-native", () => ({ Platform: mocks.platform, AppState: mocks.appState }))
vi.mock("@/infrastructure/auth/client", () => ({ authClient: { useSession: () => ({ data: { user: { id: "user-1", rol: "LIGA" } } }) } }))
vi.mock("@/features/users/hooks/useAccountQuota", () => ({ useAccountQuota: () => ({}) }))
vi.mock("./useBilling", () => ({ useBillingState: () => ({}) }))
vi.mock("react-native-purchases", () => ({ PURCHASES_ERROR_CODE: { PAYMENT_PENDING_ERROR: "20", PURCHASE_CANCELLED_ERROR: "1" } }))
vi.mock("@react-native-async-storage/async-storage", () => ({ default: { getItem: mocks.getItem, setItem: mocks.setItem, removeItem: mocks.removeItem } }))
vi.mock("@/infrastructure/billing/revenueCatNative", () => ({ adFreeStoreClient: { purchase: mocks.purchase, restore: mocks.restore } }))
vi.mock("../ad-free", () => ({
  adFreeKey: (userId: string) => ["billing", "ad-free", userId],
  adFreeApi: { state: mocks.state, start: mocks.start, outcome: mocks.outcome, sync: mocks.sync },
}))

const selection = { offeringId: "tenka_ad_free_v1", packageId: "$rc_monthly", productIdentifier: "tenka_ad_free:monthly", subscriptionPeriod: "P1M" }
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(() => useAdFree("user-1", true), { wrapper })
}
describe("ad-free purchase and recovery", () => {
  afterEach(async () => { cleanup(); await waitFor(() => expect(nativePresentation.getSnapshot()).toBeNull()) })
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.platform.OS = "android"
    mocks.state.mockResolvedValue({ enabled: true, purchasesEnabled: true, billingAccountId: "billing-test", activeAttempt: null })
    mocks.start.mockResolvedValue({ attemptId: "attempt-1", billingAccountId: "billing-test", openStore: true, selection })
    mocks.getItem.mockResolvedValue(null)
    mocks.setItem.mockResolvedValue(undefined)
    mocks.removeItem.mockResolvedValue(undefined)
    mocks.outcome.mockResolvedValue({ verification: "SUCCESS" })
    mocks.sync.mockResolvedValue({ verification: "SUCCESS" })
  })

  it("persists the attempt before opening the exact server-selected package", async () => {
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    await act(async () => { await result.current.purchase() })
    expect(mocks.start).toHaveBeenCalledWith("GOOGLE", "PURCHASE", expect.any(String))
    expect(mocks.setItem.mock.invocationCallOrder[0]).toBeLessThan(mocks.purchase.mock.invocationCallOrder[0])
    expect(mocks.purchase).toHaveBeenCalledWith("billing-test", selection)
    expect(mocks.outcome).toHaveBeenCalledWith("attempt-1", "SUCCESS")
  })

  it.each([{ userCancelled: true }, { code: "1" }, { code: 1 }])("handles iOS cancellation normally and releases native ownership: %j", async (error) => {
    mocks.platform.OS = "ios"
    mocks.purchase.mockRejectedValue(error)
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    await act(async () => { expect(await result.current.purchase()).toEqual({ outcome: "CANCELED" }) })
    expect(mocks.start).toHaveBeenCalledWith("APPLE", "PURCHASE", expect.any(String))
    expect(mocks.outcome).toHaveBeenCalledWith("attempt-1", "CANCELED")
    expect(result.current.busy).toBe(false)
    await waitFor(() => expect(nativePresentation.getSnapshot()).toBeNull())
  })

  it("keeps cancellation durable when reporting fails, while returning control to the user", async () => {
    mocks.purchase.mockRejectedValue({ code: "1" })
    mocks.outcome.mockRejectedValue(new Error("offline"))
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    await act(async () => { expect(await result.current.purchase()).toEqual({ outcome: "CANCELED", reportPending: true }) })
    expect(result.current.busy).toBe(false)
    expect(mocks.setItem).toHaveBeenLastCalledWith("ad-free-operation:user-1", JSON.stringify({ attemptId: "attempt-1", outcome: "CANCELED" }))
    expect(mocks.removeItem).not.toHaveBeenCalled()
  })

  it("finishes cancellation without waiting for unrelated query refetches", async () => {
    mocks.purchase.mockRejectedValue({ userCancelled: true })
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    mocks.state.mockImplementation(() => new Promise(() => {}))
    await act(async () => { expect(await result.current.purchase()).toEqual({ outcome: "CANCELED" }) })
    expect(result.current.busy).toBe(false)
  })

  it("does not create an attempt while another native dialog owns the presentation", async () => {
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    const lease = nativePresentation.acquire("ad-consent")!
    try {
      await act(async () => { await expect(result.current.purchase()).rejects.toThrow("ventana actual") })
      expect(mocks.start).not.toHaveBeenCalled()
    } finally { lease.release() }
  })

  it("releases presentation and busy state when preparing the checkout fails", async () => {
    mocks.start.mockRejectedValue(new Error("server unavailable"))
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    await act(async () => { await expect(result.current.purchase()).rejects.toThrow("server unavailable") })
    expect(result.current.busy).toBe(false)
    expect(mocks.purchase).not.toHaveBeenCalled()
    await waitFor(() => expect(nativePresentation.getSnapshot()).toBeNull())
  })

  it("restores purchases without calling the purchase method", async () => {
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    await act(async () => { await result.current.restore() })
    expect(mocks.restore).toHaveBeenCalledWith("billing-test")
    expect(mocks.purchase).not.toHaveBeenCalled()
  })

  it("reports ambiguous store errors without treating them as cancellation or granting coverage", async () => {
    mocks.purchase.mockRejectedValue(new Error("Network failed after opening store"))
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    await act(async () => { await result.current.purchase() })
    expect(mocks.outcome).toHaveBeenCalledWith("attempt-1", "AMBIGUOUS")
    expect(result.current.data?.coverage).toBeUndefined()
  })

  it("never opens the store when replaying an existing backend attempt", async () => {
    mocks.start.mockResolvedValue({ attemptId: "attempt-1", billingAccountId: "billing-test", openStore: false, selection })
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    await act(async () => { await result.current.purchase() })
    expect(mocks.purchase).not.toHaveBeenCalled()
    expect(mocks.sync).toHaveBeenCalledOnce()
  })

  it("recovers an interrupted attempt on mount only by synchronizing", async () => {
    mocks.getItem.mockResolvedValue(JSON.stringify({ attemptId: "interrupted-attempt" }))
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    expect(mocks.sync).toHaveBeenCalledOnce()
    expect(mocks.purchase).not.toHaveBeenCalled()
    expect(mocks.restore).not.toHaveBeenCalled()
  })

  it("automatically replays the saved result after a network failure without another charge", async () => {
    mocks.outcome.mockRejectedValueOnce(new Error("API unavailable"))
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    await act(async () => { expect(await result.current.purchase()).toEqual({ outcome: "SUCCESS", reportPending: true }) })
    expect(mocks.setItem).toHaveBeenLastCalledWith("ad-free-operation:user-1", JSON.stringify({ attemptId: "attempt-1", outcome: "SUCCESS" }))
    expect(mocks.removeItem).not.toHaveBeenCalled()
    expect(result.current.pending).toBe(true)
    mocks.getItem.mockResolvedValue(mocks.setItem.mock.calls.at(-1)![1])
    await act(async () => { await result.current.purchase() })
    const listener = mocks.appState.addEventListener.mock.calls.at(-1)![1]
    await act(async () => { listener("active"); listener("active") })
    await waitFor(() => expect(result.current.pending).toBe(false))
    expect(mocks.outcome).toHaveBeenCalledTimes(2)
    expect(mocks.removeItem).toHaveBeenCalledOnce()
    expect(mocks.purchase).toHaveBeenCalledOnce()
    expect(mocks.start).toHaveBeenCalledOnce()
  })

  it("resumes a saved payment at app startup without opening the subscription screen or the store", async () => {
    mocks.getItem.mockResolvedValue(JSON.stringify({ attemptId: "saved", outcome: "SUCCESS" }))
    const state = { enabled: true, activeAttempt: null, management: { code: "PLAN_1" } }
    mocks.outcome.mockResolvedValue({ verification: "SUCCESS", state })
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}><SubscriptionProvider>{children}</SubscriptionProvider></QueryClientProvider>
    )
    const { result } = renderHook(() => useSubscription(), { wrapper })
    await waitFor(() => expect(result.current.data?.management?.code).toBe("PLAN_1"))
    expect(mocks.outcome).toHaveBeenCalledWith("saved", "SUCCESS")
    expect(mocks.purchase).not.toHaveBeenCalled()
    expect(mocks.start).not.toHaveBeenCalled()
    expect(mocks.removeItem).toHaveBeenCalledWith("ad-free-operation:user-1")
  })

  it("updates access after a delayed server confirmation without opening the store twice", async () => {
    const pending = { enabled: true, activeAttempt: { id: "attempt-1", status: "VERIFYING" }, management: { code: "FREE" } }
    const paid = { enabled: true, activeAttempt: null, management: { code: "PLAN_1" } }
    mocks.outcome.mockResolvedValue({ state: pending })
    mocks.sync.mockResolvedValue({ state: paid })
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    mocks.state.mockResolvedValue(pending)
    await act(async () => { await result.current.purchase() })
    await waitFor(() => expect(result.current.pending).toBe(true))
    await act(async () => { await result.current.purchase() })
    await act(async () => { mocks.appState.addEventListener.mock.calls.at(-1)![1]("active") })
    await waitFor(() => expect(result.current.data?.management?.code).toBe("PLAN_1"))
    expect(result.current.pending).toBe(false)
    expect(mocks.purchase).toHaveBeenCalledOnce()
    expect(mocks.start).toHaveBeenCalledOnce()
  })

  it("bounds background retries for an unresolved attempt and exposes support", async () => {
    mocks.state.mockResolvedValue({ enabled: true, activeAttempt: { id: "pending", status: "PREPARED" } })
    vi.useFakeTimers()
    try {
      const { result } = setup()
      await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
      expect(result.current.pending).toBe(true)
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000) })
      expect(mocks.sync).toHaveBeenCalledTimes(4)
      expect(result.current.delayed).toBe(true)
      expect(mocks.outcome).not.toHaveBeenCalled()
      expect(mocks.purchase).not.toHaveBeenCalled()
    } finally { vi.useRealTimers() }
  })
})
