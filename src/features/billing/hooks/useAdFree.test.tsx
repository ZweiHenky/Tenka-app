// @vitest-environment jsdom
import type { ReactNode } from "react"
import { act, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useAdFree } from "./useAdFree"
const mocks = vi.hoisted(() => ({
  state: vi.fn(), start: vi.fn(), outcome: vi.fn(), sync: vi.fn(), purchase: vi.fn(), restore: vi.fn(),
  getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(),
}));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }))
vi.mock("react-native-purchases", () => ({ PURCHASES_ERROR_CODE: { PAYMENT_PENDING_ERROR: "20" } }))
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
  beforeEach(() => {
    vi.resetAllMocks()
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

  it("keeps the durable outcome when reporting fails after a successful store operation", async () => {
    mocks.outcome.mockRejectedValue(new Error("API unavailable"))
    const { result } = setup()
    await waitFor(() => expect(result.current.busy).toBe(false))
    await act(async () => { await expect(result.current.purchase()).rejects.toThrow("API unavailable") })
    expect(mocks.setItem).toHaveBeenLastCalledWith("ad-free-operation:user-1", JSON.stringify({ attemptId: "attempt-1", outcome: "SUCCESS" }))
    expect(mocks.removeItem).not.toHaveBeenCalled()
  })
})
