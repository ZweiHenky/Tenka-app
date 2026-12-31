import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  gatherConsent: vi.fn(), initialize: vi.fn(), show: vi.fn(), load: vi.fn(), destroy: vi.fn(),
  requestInfoUpdate: vi.fn(), showPrivacyOptionsForm: vi.fn(), create: vi.fn(),
  listeners: new Map<string, Set<() => void>>(), appState: { currentState: "active" },
  constants: { executionEnvironment: "bare" },
  platform: { OS: "android" },
  enabled: true,
}))
vi.mock("./config", () => ({ get ADS_ENABLED() { return mocks.enabled } }))
vi.mock("expo-constants", () => ({ default: mocks.constants, ExecutionEnvironment: { StoreClient: "storeClient" } }))
vi.mock("react-native", () => ({ AppState: mocks.appState, Platform: mocks.platform }))
vi.mock("react-native-google-mobile-ads", () => ({
  default: () => ({ initialize: mocks.initialize }),
  AdsConsent: { gatherConsent: mocks.gatherConsent, requestInfoUpdate: mocks.requestInfoUpdate, showPrivacyOptionsForm: mocks.showPrivacyOptionsForm },
  AdEventType: { LOADED: "loaded", CLOSED: "closed", ERROR: "error", OPENED: "opened" },
  TestIds: { INTERSTITIAL: "test-interstitial" },
  InterstitialAd: { createForAdRequest: mocks.create },
}))

function emit(event: string) { [...(mocks.listeners.get(event) ?? [])].forEach((listener) => listener()) }

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  mocks.enabled = true
  mocks.listeners.clear()
  mocks.constants.executionEnvironment = "bare"
  mocks.appState.currentState = "active"
  mocks.gatherConsent.mockResolvedValue({ canRequestAds: true })
  mocks.initialize.mockResolvedValue([])
  mocks.show.mockResolvedValue(undefined)
  mocks.create.mockImplementation(() => ({
    load: mocks.load, show: mocks.show, destroy: mocks.destroy,
    addAdEventListener: (event: string, listener: () => void) => {
      const listeners = mocks.listeners.get(event) ?? new Set()
      listeners.add(listener)
      mocks.listeners.set(event, listeners)
      return () => { listeners.delete(listener) }
    },
  }))
})

describe.each(["android", "ios"])("%s native ad lifecycle", (platform) => {
  beforeEach(() => { mocks.platform.OS = platform })

  it("keeps native consent, privacy and initialization off when ads are disabled", async () => {
    mocks.enabled = false
    const native = await import("./native.native")
    expect(await native.initializeAds()).toBeNull()
    await native.openAdPrivacy()
    expect(mocks.gatherConsent).not.toHaveBeenCalled()
    expect(mocks.initialize).not.toHaveBeenCalled()
    expect(mocks.requestInfoUpdate).not.toHaveBeenCalled()
    expect(mocks.showPrivacyOptionsForm).not.toHaveBeenCalled()
  })

  it("selects the live interstitial for the current platform", async () => {
    const native = await import("./native.native")
    const sdk = (await native.initializeAds())!
    native.prepareInterstitial(sdk, true)
    expect(mocks.create).toHaveBeenCalledWith(platform === "ios"
      ? "ca-app-pub-3582580400603793/9532586995"
      : "ca-app-pub-3582580400603793/9958797718")
    expect(mocks.gatherConsent.mock.invocationCallOrder[0]).toBeLessThan(mocks.initialize.mock.invocationCallOrder[0])
  })
  it("never initializes or requests inventory without consent", async () => {
    mocks.gatherConsent.mockResolvedValue({ canRequestAds: false })
    const native = await import("./native.native")
    expect(await native.initializeAds()).toBeNull()
    expect(mocks.initialize).not.toHaveBeenCalled()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it("does not load the native SDK in Expo Go", async () => {
    mocks.constants.executionEnvironment = "storeClient"
    const native = await import("./native.native")
    expect(await native.initializeAds()).toBeNull()
    expect(mocks.gatherConsent).not.toHaveBeenCalled()
  })

  it("does not replay an opportunity when inventory eventually loads", async () => {
    const native = await import("./native.native")
    const sdk = (await native.initializeAds())!
    native.prepareInterstitial(sdk, false)
    const opened = vi.fn()
    await native.showInterstitial(opened)
    emit("loaded")
    expect(mocks.show).not.toHaveBeenCalled()
    expect(opened).not.toHaveBeenCalled()
    expect(mocks.create).toHaveBeenCalledWith("test-interstitial")
  })

  it("serializes fullscreen shows, waits for closure, counts actual opens and destroys inventory", async () => {
    const native = await import("./native.native")
    const sdk = (await native.initializeAds())!
    native.prepareInterstitial(sdk, false)
    emit("loaded")
    const opened = vi.fn()
    const showing = native.showInterstitial(opened)
    await native.showInterstitial(opened)
    expect(mocks.show).toHaveBeenCalledTimes(1)
    expect(opened).not.toHaveBeenCalled()
    emit("opened")
    expect(opened).toHaveBeenCalledTimes(1)
    native.discardInterstitial()
    expect(mocks.destroy).not.toHaveBeenCalled()
    emit("closed")
    await showing
    expect(mocks.destroy).toHaveBeenCalledTimes(1)
  })

  it("keeps navigation usable after native show rejection and skips background presentation", async () => {
    const native = await import("./native.native")
    const sdk = (await native.initializeAds())!
    native.prepareInterstitial(sdk, false)
    emit("loaded")
    mocks.appState.currentState = "background"
    await native.showInterstitial(vi.fn())
    expect(mocks.show).not.toHaveBeenCalled()
    mocks.appState.currentState = "active"
    mocks.show.mockRejectedValueOnce(new Error("native decline"))
    await expect(native.showInterstitial(vi.fn())).resolves.toBeUndefined()
    expect(mocks.destroy).toHaveBeenCalled()
  })

  it("rechecks consent and retires loaded inventory after privacy options change", async () => {
    const native = await import("./native.native")
    const sdk = (await native.initializeAds())!
    native.prepareInterstitial(sdk, false)
    emit("loaded")
    await native.openAdPrivacy()
    expect(mocks.destroy).toHaveBeenCalled()
    mocks.gatherConsent.mockResolvedValue({ canRequestAds: false })
    expect(await native.initializeAds()).toBeNull()
    expect(mocks.initialize).toHaveBeenCalledTimes(1)
  })
})
