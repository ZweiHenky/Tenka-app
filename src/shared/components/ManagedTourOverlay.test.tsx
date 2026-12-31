// @vitest-environment jsdom
import { createElement } from "react"
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import ManagedTourOverlay from "./ManagedTourOverlay"
import { nativePresentation } from "@/shared/utils/native-presentation"

const mocks = vi.hoisted(() => ({
  pathname: "/", tour: { isActive: true, endTour: vi.fn() },
  onAppState: null as null | ((state: string) => void),
}))
vi.mock("react-native", () => ({ AppState: {
  currentState: "active", addEventListener: (_: string, callback: (state: string) => void) => {
    mocks.onAppState = callback
    return { remove: vi.fn() }
  },
} }))
vi.mock("expo-router", () => ({ usePathname: () => mocks.pathname }))
vi.mock("@wrack/react-native-tour-guide", () => ({
  useTourGuide: () => mocks.tour,
  TourGuideOverlay: () => createElement("div", { "data-testid": "tour" }),
}))

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  mocks.pathname = "/"
  mocks.tour.isActive = true
})
afterEach(async () => {
  cleanup()
  await vi.runOnlyPendingTimersAsync()
  vi.useRealTimers()
  expect(nativePresentation.getSnapshot()).toBeNull()
})

describe("managed tutorial presentation", () => {
  it("waits for ad consent to close before mounting the tutorial Modal", async () => {
    const consent = nativePresentation.acquire("ad-consent")!
    render(<ManagedTourOverlay />)
    expect(screen.queryByTestId("tour")).toBeNull()
    act(() => consent.releaseAfterDismissal())
    await act(async () => { await vi.advanceTimersByTimeAsync(350) })
    expect(screen.getByTestId("tour")).toBeTruthy()
    expect(nativePresentation.getSnapshot()?.kind).toBe("tour")
  })

  it("ends a tutorial when navigating away and releases its presentation", async () => {
    const view = render(<ManagedTourOverlay />)
    expect(screen.getByTestId("tour")).toBeTruthy()
    mocks.pathname = "/account/billing"
    view.rerender(<ManagedTourOverlay />)
    expect(mocks.tour.endTour).toHaveBeenCalledOnce()
    mocks.tour.isActive = false
    view.rerender(<ManagedTourOverlay />)
    expect(screen.queryByTestId("tour")).toBeNull()
    await act(async () => { await vi.advanceTimersByTimeAsync(350) })
    expect(nativePresentation.getSnapshot()).toBeNull()
  })

  it("unmounts the native Modal during background and remeasures on return", async () => {
    render(<ManagedTourOverlay />)
    act(() => mocks.onAppState?.("background"))
    expect(screen.queryByTestId("tour")).toBeNull()
    await act(async () => { await vi.advanceTimersByTimeAsync(350) })
    act(() => mocks.onAppState?.("active"))
    expect(screen.getByTestId("tour")).toBeTruthy()
  })
})
