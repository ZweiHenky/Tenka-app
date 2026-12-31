import Constants, { ExecutionEnvironment } from "expo-constants"
import { AppState, Platform } from "react-native"
import { adUnitsForPlatform } from "./policy"
import { ADS_ENABLED } from "./config"

export type AdsSdk = typeof import("react-native-google-mobile-ads")
let sdk: AdsSdk | null = null
let initialization: Promise<AdsSdk | null> | null = null
let ad: ReturnType<AdsSdk["InterstitialAd"]["createForAdRequest"]> | null = null
let removeListeners: (() => void)[] = []
let loadedAt = 0
let showing = false
let finishShow: (() => void) | null = null

export function initializeAds(): Promise<AdsSdk | null> {
  if (!ADS_ENABLED || !adUnitsForPlatform(Platform.OS) || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return Promise.resolve(null)
  if (initialization) return initialization
  initialization = (async () => {
    const module = await import("react-native-google-mobile-ads")
    const consent = await module.AdsConsent.gatherConsent()
    if (!consent.canRequestAds) return null
    await module.default().initialize()
    sdk = module
    return sdk
  })().catch(() => null).then((result) => {
    if (!result) initialization = null
    return result
  })
  return initialization
}

export function discardInterstitial() {
  // Never destroy an ad while its native fullscreen view is still showing.
  if (showing) return
  removeListeners.forEach((remove) => remove())
  removeListeners = []
  ad?.destroy()
  ad = null
  loadedAt = 0
}

export function prepareInterstitial(module: AdsSdk, live: boolean) {
  try { prepare(module, live) } catch { discardInterstitial() }
}

function prepare(module: AdsSdk, live: boolean) {
  const units = adUnitsForPlatform(Platform.OS)
  if (!units) return
  if (showing || (ad && (!loadedAt || Date.now() - loadedAt < 3_600_000))) return
  discardInterstitial()
  ad = module.InterstitialAd.createForAdRequest(live ? units.interstitial : module.TestIds.INTERSTITIAL)
  removeListeners = [
    ad.addAdEventListener(module.AdEventType.LOADED, () => { loadedAt = Date.now() }),
    ad.addAdEventListener(module.AdEventType.CLOSED, () => {
      showing = false
      finishShow?.()
      finishShow = null
      discardInterstitial()
    }),
    ad.addAdEventListener(module.AdEventType.ERROR, () => {
      showing = false
      finishShow?.()
      finishShow = null
      discardInterstitial()
    }),
  ]
  try { ad.load() } catch { discardInterstitial() }
}

export async function showInterstitial(onOpened: () => void): Promise<void> {
  if (!sdk || !ad || !loadedAt || showing || AppState.currentState !== "active") return
  if (Date.now() - loadedAt >= 3_600_000) { discardInterstitial(); return }
  const current = ad
  showing = true
  await new Promise<void>((resolve) => {
    finishShow = resolve
    const removeOpened = current.addAdEventListener(sdk!.AdEventType.OPENED, onOpened)
    removeListeners.push(removeOpened)
    // Both synchronous exceptions and rejected native promises must leave navigation usable.
    try {
      void current.show().catch(() => {
        showing = false
        finishShow = null
        discardInterstitial()
        resolve()
      })
    } catch {
      showing = false
      finishShow = null
      discardInterstitial()
      resolve()
    }
  })
}

export async function openAdPrivacy() {
  if (!ADS_ENABLED || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return
  const module = sdk ?? await import("react-native-google-mobile-ads")
  try {
    await module.AdsConsent.requestInfoUpdate()
    await module.AdsConsent.showPrivacyOptionsForm()
  } finally {
    // Re-gather and re-check consent before the next request, including errors.
    initialization = null
    discardInterstitial()
  }
}
