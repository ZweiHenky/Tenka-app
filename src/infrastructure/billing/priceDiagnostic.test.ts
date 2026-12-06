import { describe, expect, it, vi } from "vitest"
import type { PurchasesOfferings } from "react-native-purchases"
import { loadDiagnosedPrice } from "./priceDiagnostic"

const selection = { offeringId: "tenka_plan_1_v1", packageId: "$rc_monthly", productIdentifier: "studio.tenka.plan1.monthly.v1", subscriptionPeriod: "P1M" }
const run = (getOfferings: () => Promise<PurchasesOfferings>) => loadDiagnosedPrice({ selection, context: "ios preview", attach: async () => ({ status: "READY" }), getOfferings })

describe("price diagnostics", () => {
  const failOfferings = async () => { throw { code: "23", userInfo: { readableErrorCode: "CONFIGURATION_ERROR", underlyingError: { domain: "SKErrorDomain", code: 5, message: "private-receipt" }, underlyingErrorMessage: "None of the products registered could be fetched private-key" } } }

  it("distinguishes a product returned by the store despite an offering failure", async () => {
    await expect(loadDiagnosedPrice({ selection, context: "ios", attach: async () => ({ status: "READY" }), getOfferings: failOfferings,
      getProducts: async () => [{ identifier: selection.productIdentifier, subscriptionPeriod: "P1M", priceString: "$500", currencyCode: "MXN" }] as any,
      getStorefront: async () => ({ countryCode: "MEX" }),
    })).rejects.toMatchObject({ report: expect.stringMatching(/CONFIGURATION_ERROR[\s\S]*SKErrorDomain; código: 5[\s\S]*STORE_PRODUCTS_UNAVAILABLE[\s\S]*PRODUCT_FOUND[\s\S]*MEX/) })
  })

  it("reports an empty direct query separately and sanitizes native error details", async () => {
    try {
      await loadDiagnosedPrice({ selection, context: "ios", attach: async () => ({ status: "READY" }), getOfferings: failOfferings,
        getProducts: async () => [], getStorefront: async () => null })
      expect.unreachable()
    } catch (error) {
      const report = (error as { report: string }).report
      expect(report).toContain("PRODUCT_NOT_RETURNED")
      expect(report).not.toContain("private")
    }
  })

  it("retains the original failure when diagnostic queries fail", async () => {
    await expect(loadDiagnosedPrice({ selection, context: "ios", attach: async () => ({ status: "READY" }), getOfferings: failOfferings,
      getProducts: async () => { throw { code: 2, message: "secret" } }, getStorefront: async () => { throw new Error("secret") },
    })).rejects.toMatchObject({ report: expect.stringMatching(/SDK_23[\s\S]*PRODUCT_QUERY_FAILED; código: 2[\s\S]*consulta fallida/) })
  })

  it("bounds diagnostic calls that do not respond", async () => {
    vi.useFakeTimers()
    try {
      const result = loadDiagnosedPrice({ selection, context: "ios", attach: async () => ({ status: "READY" }), getOfferings: failOfferings,
        getProducts: () => new Promise(() => {}), getStorefront: () => new Promise(() => {}),
      })
      const assertion = expect(result).rejects.toMatchObject({ report: expect.stringContaining("PRODUCT_QUERY_FAILED") })
      await vi.advanceTimersByTimeAsync(8000)
      await assertion
    } finally { vi.useRealTimers() }
  })

  it("distinguishes a store rejection without exposing raw error metadata", async () => {
    try {
      await run(async () => { throw { code: "23", message: "secret-receipt", userInfo: { apiKey: "secret-key" } } })
      expect.unreachable()
    } catch (error) {
      const report = (error as { report: string }).report
      expect(report).toContain("STORE_OFFERINGS")
      expect(report).toContain("SDK_23")
      expect(report).not.toContain("secret")
    }
  })

  it("identifies a missing offering", async () => {
    await expect(run(async () => ({ all: {} }) as PurchasesOfferings)).rejects.toMatchObject({ report: expect.stringContaining("MISSING_OFFERING") })
  })

  it("reports the actual period on a mismatched monthly package", async () => {
    const offerings = { all: { tenka_plan_1_v1: { identifier: selection.offeringId, availablePackages: [{ identifier: selection.packageId, offeringIdentifier: selection.offeringId, product: { identifier: selection.productIdentifier, subscriptionPeriod: "P1Y", priceString: "$500", currencyCode: "MXN" } }] } } } as unknown as PurchasesOfferings
    await expect(run(async () => offerings)).rejects.toMatchObject({ report: expect.stringContaining("PERIOD_MISMATCH") })
    const offering = offerings.all.tenka_plan_1_v1
    const item = offering.availablePackages[0]
    const corrected = { all: { tenka_plan_1_v1: { ...offering, availablePackages: [{ ...item, product: { ...item.product, subscriptionPeriod: "P1M" } }] } } } as unknown as PurchasesOfferings
    await expect(run(async () => corrected)).resolves.toEqual({ price: "$500", currency: "MXN" })
  })
})
