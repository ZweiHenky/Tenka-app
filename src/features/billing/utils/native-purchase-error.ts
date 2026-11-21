// Do not carry native messages/userInfo: they can contain receipts and account details.
export function nativePurchaseErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined
  const code = (error as { code?: unknown }).code
  if (typeof code !== "string" && typeof code !== "number") return undefined
  const value = String(code)
  return /^[0-9]{1,3}$/.test(value) ? value : undefined
}

export type NativePurchaseErrorReason = "UNSUPPORTED_REPLACEMENT_MODE" | "SOURCE_PURCHASE_NOT_FOUND"

export function nativePurchaseErrorReason(error: unknown): NativePurchaseErrorReason | undefined {
  if (!error || typeof error !== "object") return undefined
  const candidate = error as { message?: unknown; userInfo?: { underlyingErrorMessage?: unknown } }
  const text = [candidate.message, candidate.userInfo?.underlyingErrorMessage]
    .filter((value): value is string => typeof value === "string").join(" ")
  if (/replacement mode.{0,100}(not supported|unsupported|not allowed)/i.test(text)) return "UNSUPPORTED_REPLACEMENT_MODE"
  if (/no existing purchase|could not find.{0,60}purchase|purchase.{0,60}not found/i.test(text)) return "SOURCE_PURCHASE_NOT_FOUND"
  return undefined
}
