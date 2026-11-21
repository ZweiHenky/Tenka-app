import { describe, expect, it } from "vitest"
import { nativePurchaseErrorCode, nativePurchaseErrorReason } from "./native-purchase-error"

describe("native purchase error diagnostics", () => {
  it("retains only a bounded numeric SDK code", () => {
    expect(nativePurchaseErrorCode({ code: "3", message: "receipt secret", userInfo: { token: "secret" } })).toBe("3")
    expect(nativePurchaseErrorCode({ code: 10 })).toBe("10")
  })
  it.each([null, new Error("receipt secret"), { code: "receipt secret" }, { code: "1234" }, { code: {} }])(
    "rejects unstructured or unsafe diagnostics: %j", (error) => expect(nativePurchaseErrorCode(error)).toBeUndefined(),
  )
  it("classifies known rejection reasons without returning the original message", () => {
    expect(nativePurchaseErrorReason({ message: "Requested replacement mode is not supported for this subscription. receipt secret" }))
      .toBe("UNSUPPORTED_REPLACEMENT_MODE")
    expect(nativePurchaseErrorReason({ userInfo: { underlyingErrorMessage: "No existing purchase for product secret" } }))
      .toBe("SOURCE_PURCHASE_NOT_FOUND")
    expect(nativePurchaseErrorReason({ message: "receipt secret" })).toBeUndefined()
  })
})
