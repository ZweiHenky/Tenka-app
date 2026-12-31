import { PURCHASES_ERROR_CODE } from "react-native-purchases"

export function isPurchaseCancellation(error: unknown): boolean {
  const value = error as { userCancelled?: boolean; code?: string | number } | null
  return value?.userCancelled === true || (value?.code !== undefined && String(value.code) === String(PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR))
}

/** Expected cancellations must not open the development error overlay. Other SDK errors stay errors. */
export function logRevenueCatMessage(level: string, message: string) {
  if (/\bpurchase was cancel(?:l)?ed\b/i.test(message)) console.info("[RevenueCat]", message)
  else if (level === "ERROR") console.error("[RevenueCat]", message)
  else if (level === "WARN") console.warn("[RevenueCat]", message)
  else if (level === "DEBUG") console.debug("[RevenueCat]", message)
  else console.info("[RevenueCat]", message)
}
