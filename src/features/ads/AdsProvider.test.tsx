// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ReactNode } from "react"
import { AdsProvider } from "./AdsProvider"
import { useAds, useBlockAds } from "./context"
import { nativePresentation } from "@/shared/utils/native-presentation"
import { adFreeKey, type AdFreeState } from "@/features/billing/ad-free"

const mocks = vi.hoisted(() => ({
  adsEnabled: true,
  startupBlocked: false,
  platform: { OS: "android" },
  session: { data: null as { user: { id: string; rol: string } } | null, isPending: false },
  route: ["(drawer)"] as string[],
  league: { isSuccess: true, data: { adCoverage: { adsSuppressed: false, validUntil: null as string | null } }, refetch: vi.fn() },
  state: vi.fn(), initialize: vi.fn(), prepare: vi.fn(), discard: vi.fn(), show: vi.fn(),
  privacy: vi.fn(), tour: { isActive: false },
}))
vi.mock("./config", () => ({ get ADS_ENABLED() { return mocks.adsEnabled } }))
vi.mock("react-native", () => ({
  Platform: mocks.platform, Keyboard: { isVisible: () => false },
  AppState: { addEventListener: () => ({ remove: vi.fn() }) },
}))
vi.mock("expo-router", () => ({ useSegments: () => mocks.route, useGlobalSearchParams: () => ({ id: "league" }) }))
vi.mock("@wrack/react-native-tour-guide", () => ({ useTourGuide: () => mocks.tour }))
vi.mock("@/infrastructure/auth/client", () => ({ authClient: { useSession: () => mocks.session } }))
vi.mock("@/infrastructure/api/client", () => ({ api: { get: () => mocks.state() } }))
vi.mock("@/features/league/hooks/useLeagues", () => ({ useLeague: () => mocks.league }))
vi.mock("./native", () => ({ initializeAds: mocks.initialize, prepareInterstitial: mocks.prepare,
  discardInterstitial: mocks.discard, showInterstitial: mocks.show, openAdPrivacy: mocks.privacy }))

let client: QueryClient
function StartupBlocker({ children }: { children: ReactNode }) {
  useBlockAds(mocks.startupBlocked)
  return children
}
function setup() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return renderHook(() => useAds(), { wrapper: ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={client}><AdsProvider><StartupBlocker>{children}</StartupBlocker></AdsProvider></QueryClientProvider> })
}
function state(code: "FREE" | "PLAN_1", paidUntil: string | null = null) {
  return { management: { code, paidUntil } } as AdFreeState
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.adsEnabled = true
  mocks.startupBlocked = false
  vi.stubGlobal("__DEV__", true)
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callback(0); return 1 })
  mocks.session.data = null
  mocks.session.isPending = false
  mocks.route = ["(drawer)"]
  mocks.tour.isActive = false
  mocks.league.data.adCoverage = { adsSuppressed: false, validUntil: null }
  mocks.initialize.mockResolvedValue({})
  mocks.state.mockResolvedValue({ data: { success: true, data: state("FREE") } })
  mocks.show.mockImplementation(async (opened: () => void) => opened())
})
afterEach(async () => {
  cleanup(); client?.clear(); vi.unstubAllGlobals(); vi.useRealTimers()
  await waitFor(() => expect(nativePresentation.getSnapshot()).toBeNull())
})

describe.each(["android", "ios"])("%s authoritative ad coverage and presentation", (platform) => {
  beforeEach(() => { mocks.platform.OS = platform })
  it("defers consent until startup blockers release, and serializes a queued native window", async () => {
    mocks.startupBlocked = true
    const hook = setup()
    expect(mocks.initialize).not.toHaveBeenCalled()
    const other = nativePresentation.acquire("purchase")!
    mocks.startupBlocked = false
    hook.rerender()
    expect(mocks.initialize).not.toHaveBeenCalled()
    act(() => other.release())
    await waitFor(() => expect(hook.result.current.bannerAllowed).toBe(true))
    expect(mocks.initialize).toHaveBeenCalledOnce()
  })
  it.each([null, "LIGA", "CAPITAN", "JUGADOR", "ADMINISTRADOR"])("pauses all ad loading and presentation for %s", async (rol) => {
    mocks.adsEnabled = false
    mocks.session.data = rol ? { user: { id: "free", rol } } : null
    const hook = setup()
    expect(hook.result.current.bannerAllowed).toBe(false)
    expect(hook.result.current.sdk).toBeNull()
    mocks.route = ["(public)", "liga", "[id]"]
    hook.rerender()
    expect(hook.result.current.bannerAllowed).toBe(false)
    await act(async () => {
      await hook.result.current.opportunity("public-tab")
      await hook.result.current.privacy()
    })
    mocks.route = ["(drawer)", "leagues", "league-form"]
    hook.rerender()
    await act(async () => { await hook.result.current.opportunity("management-success") })
    expect(mocks.initialize).not.toHaveBeenCalled()
    expect(mocks.prepare).not.toHaveBeenCalled()
    expect(mocks.show).not.toHaveBeenCalled()
    expect(mocks.privacy).not.toHaveBeenCalled()
    expect(mocks.state).not.toHaveBeenCalled()
  })

  it("allows anonymous free consultation, but never requests ads for a covered public league", async () => {
    mocks.route = ["(public)", "liga", "[id]"]
    mocks.league.data.adCoverage = { adsSuppressed: true, validUntil: new Date(Date.now() + 600_000).toISOString() }
    const hook = setup()
    expect(hook.result.current.bannerAllowed).toBe(false)
    expect(mocks.initialize).not.toHaveBeenCalled()
    mocks.league.data.adCoverage = { adsSuppressed: false, validUntil: null }
    hook.rerender()
    await waitFor(() => expect(hook.result.current.bannerAllowed).toBe(true))
    await waitFor(() => expect(hook.result.current.bannerAllowed).toBe(true))
  })

  it("waits for the organizer's backend state and suppresses all general/management ads for Plan 1", async () => {
    mocks.session.data = { user: { id: "paid", rol: "LIGA" } }
    let resolve!: (value: unknown) => void
    mocks.state.mockReturnValue(new Promise((done) => { resolve = done }))
    const hook = setup()
    expect(hook.result.current.bannerAllowed).toBe(false)
    expect(mocks.initialize).not.toHaveBeenCalled()
    await act(async () => resolve({ data: { success: true, data: state("PLAN_1", new Date(Date.now() + 600_000).toISOString()) } }))
    await waitFor(() => expect(client.getQueryState(adFreeKey("paid"))?.status).toBe("success"))
    expect(hook.result.current.bannerAllowed).toBe(false)
    expect(mocks.initialize).not.toHaveBeenCalled()
    mocks.route = ["(drawer)", "team", "[id]"]
    hook.rerender()
    expect(hook.result.current.bannerAllowed).toBe(false)
  })

  it("expires cached benefits at the backend deadline", async () => {
    mocks.session.data = { user: { id: "paid", rol: "LIGA" } }
    mocks.state.mockResolvedValue({ data: { success: true, data: state("PLAN_1", new Date(Date.now() + 60_000).toISOString()) } })
    const hook = setup()
    await waitFor(() => expect(client.getQueryState(adFreeKey("paid"))?.status).toBe("success"))
    expect(hook.result.current.bannerAllowed).toBe(false)
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(Date.now() + 60_001)
    hook.rerender()
    await waitFor(() => expect(hook.result.current.bannerAllowed).toBe(true))
  })

  it("rechecks paid coverage before an interstitial and cannot leak another account's cached plan", async () => {
    const hook = setup()
    await waitFor(() => expect(hook.result.current.sdk).not.toBeNull())
    mocks.session.data = { user: { id: "new-owner", rol: "LIGA" } }
    mocks.state.mockReturnValue(new Promise(() => {}))
    hook.rerender()
    expect(hook.result.current.bannerAllowed).toBe(false)
    mocks.route = ["(drawer)", "leagues", "league-form"]
    hook.rerender()
    await act(async () => { await hook.result.current.opportunity("management-success") })
    expect(mocks.show).not.toHaveBeenCalled()
  })

  it("blocks banners and fullscreen ads during stacked modals and tours", async () => {
    const hook = setup()
    await waitFor(() => expect(hook.result.current.bannerAllowed).toBe(true))
    let release1!: () => void
    let release2!: () => void
    act(() => { release1 = hook.result.current.blockPresentation(); release2 = hook.result.current.blockPresentation() })
    expect(hook.result.current.bannerAllowed).toBe(false)
    act(release1)
    expect(hook.result.current.bannerAllowed).toBe(false)
    act(release2)
    expect(hook.result.current.bannerAllowed).toBe(true)
    mocks.tour.isActive = true
    hook.rerender()
    expect(hook.result.current.bannerAllowed).toBe(false)
  })

  it("uses one budget for tab transitions and successful actions, and skips navigation races", async () => {
    const hook = setup()
    await waitFor(() => expect(hook.result.current.bannerAllowed).toBe(true))
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(Date.now() + 120_001)
    mocks.route = ["(public)", "liga", "[id]"]
    hook.rerender()
    await act(async () => { await hook.result.current.opportunity("public-tab"); await hook.result.current.opportunity("public-tab") })
    expect(mocks.show).not.toHaveBeenCalled()
    mocks.route = ["(drawer)", "leagues", "league-form"]
    hook.rerender()
    await act(async () => { await hook.result.current.opportunity("management-success") })
    expect(mocks.show).toHaveBeenCalledTimes(1)
    await act(async () => { await hook.result.current.opportunity("management-success") })
    expect(mocks.show).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(nativePresentation.getSnapshot()).toBeNull())
    vi.setSystemTime(Date.now() + 300_001)
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { frames.push(callback); return 1 })
    let pending!: Promise<void>
    act(() => { pending = hook.result.current.opportunity("management-success") })
    mocks.route = ["(drawer)", "account", "billing"]
    hook.rerender()
    await act(async () => { frames.shift()!(0); frames.shift()!(0); await pending })
    expect(mocks.show).toHaveBeenCalledTimes(1)
  })
})

it("never requests ads or opens native privacy on web", async () => {
  mocks.platform.OS = "web"
  mocks.session.data = { user: { id: "free", rol: "LIGA" } }
  const hook = setup()
  expect(hook.result.current.bannerAllowed).toBe(false)
  await act(async () => {
    await hook.result.current.privacy()
    await hook.result.current.opportunity("management-success")
  })
  expect(mocks.state).not.toHaveBeenCalled()
  expect(mocks.initialize).not.toHaveBeenCalled()
  expect(mocks.privacy).not.toHaveBeenCalled()
})
