// @vitest-environment jsdom
import { createElement, useImperativeHandle, useLayoutEffect } from "react"
import { act, cleanup, render, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import AdBanner from "./AdBanner.native"

const mocks = vi.hoisted(() => ({
  platform: { OS: "ios" },
  allowed: true, focused: true, live: false,
  load: vi.fn(), request: vi.fn(), privacy: vi.fn(),
  listeners: new Set<(state: string) => void>(),
  sdk: null as any,
}))

vi.mock("react-native", () => ({
  Platform: mocks.platform,
  AppState: { addEventListener: (_event: string, listener: (state: string) => void) => {
    mocks.listeners.add(listener)
    return { remove: () => mocks.listeners.delete(listener) }
  } },
  View: function MockView({ children, onLayout }: any) {
    useLayoutEffect(() => { onLayout?.({ nativeEvent: { layout: { width: 320 } } }) }, [onLayout])
    return createElement("div", {}, children)
  },
  Text: ({ children }: any) => createElement("span", {}, children),
  Pressable: ({ children, onPress }: any) => createElement("button", { onClick: onPress }, children),
}))
vi.mock("expo-router", () => ({ useIsFocused: () => mocks.focused, usePathname: () => "/" }))
vi.mock("@/constants/theme", () => ({ Fonts: {}, Gap: {}, Pad: {}, Radius: {}, usePalette: () => ({}) }))
vi.mock("./context", () => ({ useAds: () => ({ sdk: mocks.sdk, live: mocks.live, bannerAllowed: mocks.allowed, privacy: mocks.privacy }) }))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.listeners.clear()
  mocks.platform.OS = "ios"
  mocks.allowed = true
  mocks.focused = true
  mocks.live = false
  mocks.sdk = {
    TestIds: { ADAPTIVE_BANNER: "test-adaptive-banner" },
    BannerAdSize: { INLINE_ADAPTIVE_BANNER: "inline" },
    BannerAd: function MockBanner(props: any) {
      useImperativeHandle(props.ref, () => ({ load: mocks.load }), [])
      useLayoutEffect(() => { mocks.request(props) }, [props])
      return createElement("div")
    },
  }
})
afterEach(cleanup)

describe("mobile inline banner", () => {
  it.each(["ios", "android"])("uses adaptive test inventory in preview on %s", async (platform) => {
    mocks.platform.OS = platform
    render(<AdBanner />)
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith(expect.objectContaining({
      unitId: "test-adaptive-banner", size: "inline", width: 320, maxHeight: 120,
    })))
  })

  it.each([
    ["ios", "ca-app-pub-3582580400603793/1346588171"],
    ["android", "ca-app-pub-3582580400603793/6594267770"],
  ])("uses the matching live banner on %s", async (platform, unitId) => {
    mocks.platform.OS = platform
    mocks.live = true
    render(<AdBanner />)
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith(expect.objectContaining({ unitId })))
  })

  it("reloads an iOS banner after suspension and removes its listener on unmount", async () => {
    const view = render(<AdBanner />)
    await waitFor(() => expect(mocks.request).toHaveBeenCalled())
    act(() => { mocks.listeners.forEach((listener) => listener("background")) })
    expect(mocks.load).not.toHaveBeenCalled()
    act(() => { mocks.listeners.forEach((listener) => listener("active")) })
    expect(mocks.load).toHaveBeenCalledOnce()
    view.unmount()
    expect(mocks.listeners.size).toBe(0)
  })

  it("does not request banners when covered, unfocused or waiting for consent/SDK", () => {
    mocks.allowed = false
    const view = render(<AdBanner />)
    expect(mocks.request).not.toHaveBeenCalled()
    mocks.allowed = true
    mocks.focused = false
    view.rerender(<AdBanner />)
    expect(mocks.request).not.toHaveBeenCalled()
    mocks.focused = true
    mocks.sdk = null
    view.rerender(<AdBanner />)
    expect(mocks.request).not.toHaveBeenCalled()
  })
})
