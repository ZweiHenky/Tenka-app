import { Platform } from "react-native"
import Purchases, {
  LOG_LEVEL,
  type CustomerInfoUpdateListener,
} from "react-native-purchases"
import { env } from "@/infrastructure/config/env"
import { revenueCatApiKeyForPlatform, revenueCatLogLevel } from "./revenueCatConfig"
import { createRevenueCatRuntime, RevenueCatRuntimeError, type RevenueCatGateway } from "./revenueCatRuntime"
import type { BillingPackageSelection } from "./revenueCatPackage"
import { logRevenueCatMessage } from "./purchaseCancellation"

const gateway: RevenueCatGateway = {
  setLogLevel: (level) => {
    Purchases.setLogHandler(logRevenueCatMessage)
    return Purchases.setLogLevel(level === "DEBUG" ? LOG_LEVEL.DEBUG : LOG_LEVEL.WARN)
  },
  isConfigured: () => Purchases.isConfigured(),
  configure: (configuration) => Purchases.configure(configuration),
  getAppUserID: () => Purchases.getAppUserID(),
  logIn: (appUserId) => Purchases.logIn(appUserId),
  getOfferings: () => Purchases.getOfferings(),
  restorePurchases: () => Purchases.restorePurchases(),
  purchasePackage: (aPackage) => Purchases.purchasePackage(aPackage),
  addCustomerInfoUpdateListener: (listener: CustomerInfoUpdateListener) => {
    Purchases.addCustomerInfoUpdateListener(listener)
  },
  removeCustomerInfoUpdateListener: (listener: CustomerInfoUpdateListener) => {
    Purchases.removeCustomerInfoUpdateListener(listener)
  },
}

const runtime = createRevenueCatRuntime(gateway)

export const revenueCatClient = {
  async attach(appUserId: string) {
    const apiKey = revenueCatApiKeyForPlatform(Platform.OS, {
      apple: env.REVENUECAT_APPLE_API_KEY,
      google: env.REVENUECAT_GOOGLE_API_KEY,
    })
    if (!apiKey) {
      runtime.detach()
      return { status: "UNSUPPORTED" as const }
    }
    return runtime.attach({ apiKey, appUserId, logLevel: revenueCatLogLevel(env.APP_ENV) })
  },
  detach: runtime.detach,
  getAttachedAppUserId: runtime.getAttachedAppUserId,
  getOfferings: runtime.getOfferings,
  async getDiagnosticProducts(appUserId: string, productIdentifier: string) {
    if (runtime.getAttachedAppUserId() !== appUserId) throw new RevenueCatRuntimeError("DETACHED", "Identidad no disponible")
    const products = await Purchases.getProducts([productIdentifier])
    if (runtime.getAttachedAppUserId() !== appUserId) throw new RevenueCatRuntimeError("IDENTITY_CHANGED", "Identidad modificada")
    return products
  },
  async getDiagnosticStorefront(appUserId: string) {
    if (runtime.getAttachedAppUserId() !== appUserId) throw new RevenueCatRuntimeError("DETACHED", "Identidad no disponible")
    const storefront = await Purchases.getStorefront()
    if (runtime.getAttachedAppUserId() !== appUserId) throw new RevenueCatRuntimeError("IDENTITY_CHANGED", "Identidad modificada")
    return storefront
  },
  subscribeToCustomerInfo: runtime.subscribeToCustomerInfo,
}

// Only called with a durable backend attempt and its exact recognized package.
// SDK results never determine coverage.
export const adFreeStoreClient = {
  async purchase(appUserId: string, selection: BillingPackageSelection) {
    const attached = await revenueCatClient.attach(appUserId)
    if (attached.status !== "READY") throw new RevenueCatRuntimeError("PRE_PURCHASE_FAILED", "La tienda no está disponible")
    await runtime.purchasePackage(appUserId, selection)
  },
  async restore(appUserId: string) {
    const attached = await revenueCatClient.attach(appUserId)
    if (attached.status !== "READY") throw new RevenueCatRuntimeError("PRE_PURCHASE_FAILED", "La tienda no está disponible")
    await runtime.restorePurchases(appUserId)
  },
}
