import { afterEach, describe, expect, it, vi } from "vitest"
import { isPurchaseCancellation, logRevenueCatMessage } from "./purchaseCancellation"
vi.mock("react-native-purchases", () => ({ PURCHASES_ERROR_CODE: { PURCHASE_CANCELLED_ERROR: "1" } }))
afterEach(() => vi.restoreAllMocks())

describe("expected purchase cancellation", () => {
  it("recognizes the cancellation flag or SDK code without swallowing real errors", () => {
    for (const error of [{ userCancelled: true }, { code: "1" }, { code: 1 }]) expect(isPurchaseCancellation(error)).toBe(true)
    for (const error of [null, new Error("network"), { code: "23" }, { code: "20" }]) expect(isPurchaseCancellation(error)).toBe(false)
  })
  it("logs user cancellation as information but preserves configuration errors", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {})
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    logRevenueCatMessage("ERROR", "Purchase was cancelled.")
    expect(info).toHaveBeenCalledOnce()
    expect(error).not.toHaveBeenCalled()
    logRevenueCatMessage("ERROR", "None of the products could be fetched")
    expect(error).toHaveBeenCalledOnce()
  })
})
