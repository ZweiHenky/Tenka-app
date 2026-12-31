// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NotificationPermissionProvider, useNotificationPermission } from "./NotificationPermissionProvider"
import { nativePresentation } from "@/shared/utils/native-presentation"

const mocks = vi.hoisted(() => ({
  initialize: vi.fn(), getItem: vi.fn(), setItem: vi.fn(), granted: vi.fn(), canRequest: vi.fn(), optedIn: vi.fn(),
  request: vi.fn(), optIn: vi.fn(), settings: vi.fn(), info: vi.fn(), error: vi.fn(),
  pathname: "/", tourActive: false,
  appListener: null as null | ((state: string) => void),
  permissionListener: null as null | (() => void),
  modal: null as null | { visible: boolean; onClose: () => void; onConfirm: () => void },
}))
vi.mock("react-native", () => ({
  AppState: { currentState: "active", addEventListener: (_: string, callback: (state: string) => void) => {
    mocks.appListener = callback
    return { remove: vi.fn() }
  } },
  Linking: { openSettings: mocks.settings },
}))
vi.mock("expo-router", () => ({ usePathname: () => mocks.pathname }))
vi.mock("@wrack/react-native-tour-guide", () => ({ useTourGuide: () => ({ isActive: mocks.tourActive }) }))
vi.mock("@/infrastructure/notifications/oneSignalRuntime", () => ({ initializeOneSignal: mocks.initialize }))
vi.mock("@react-native-async-storage/async-storage", () => ({ default: { getItem: mocks.getItem, setItem: mocks.setItem } }))
vi.mock("react-native-onesignal", () => ({ OneSignal: {
  Notifications: {
    getPermissionAsync: mocks.granted, canRequestPermission: mocks.canRequest, requestPermission: mocks.request,
    addEventListener: (_: string, callback: () => void) => { mocks.permissionListener = callback }, removeEventListener: vi.fn(),
  },
  User: { pushSubscription: { getOptedInAsync: mocks.optedIn, optIn: mocks.optIn, addEventListener: vi.fn(), removeEventListener: vi.fn() } },
} }))
vi.mock("@/shared/components/ConfirmationModal", () => ({ default: (props: typeof mocks.modal) => { mocks.modal = props; return null } }))
vi.mock("@/shared/components/Toast", () => ({ useToast: () => ({ info: mocks.info, error: mocks.error }) }))
vi.mock("@/features/ads/context", () => ({ useBlockAds: vi.fn() }))

function setup() {
  return renderHook(useNotificationPermission, { wrapper: NotificationPermissionProvider })
}

describe("notification permission onboarding", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.pathname = "/"
    mocks.tourActive = false
    mocks.modal = null
    mocks.appListener = null
    mocks.permissionListener = null
    mocks.initialize.mockReturnValue(true)
    mocks.getItem.mockResolvedValue(null)
    mocks.setItem.mockResolvedValue(undefined)
    mocks.granted.mockResolvedValue(false)
    mocks.canRequest.mockResolvedValue(true)
    mocks.optedIn.mockResolvedValue(false)
    mocks.request.mockResolvedValue(false)
    mocks.settings.mockResolvedValue(undefined)
  })
  afterEach(async () => {
    cleanup()
    if (vi.isFakeTimers()) await vi.runOnlyPendingTimersAsync()
    vi.useRealTimers()
    await waitFor(() => expect(nativePresentation.getSnapshot()).toBeNull())
  })

  it("shows once without requesting permission, then remembers dismissal across remounts", async () => {
    const first = setup()
    await waitFor(() => expect(first.result.current.state).not.toBeNull())
    expect(first.result.current.blockHomeTour).toBe(true)
    await waitFor(() => expect(mocks.modal?.visible).toBe(true))
    expect(mocks.request).not.toHaveBeenCalled()
    expect(mocks.setItem).toHaveBeenCalledWith("notification-permission-intro-v1", "seen")
    act(() => mocks.modal?.onClose())
    expect(first.result.current.blockHomeTour).toBe(false)
    first.unmount()
    vi.useRealTimers()
    mocks.getItem.mockResolvedValue("seen")
    const second = setup()
    await waitFor(() => expect(second.result.current.blockHomeTour).toBe(false))
    expect(mocks.modal?.visible).toBe(false)
  })

  it("waits for the active tutorial to finish before showing the invitation", async () => {
    mocks.tourActive = true
    const hook = setup()
    await waitFor(() => expect(hook.result.current.state).not.toBeNull())
    vi.useFakeTimers()
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(mocks.modal?.visible).toBe(false)
    mocks.tourActive = false
    hook.rerender()
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    expect(mocks.modal?.visible).toBe(true)
  })

  it("does not present its invitation over an in-flight ad consent controller", async () => {
    const consent = nativePresentation.acquire("ad-consent")!
    const hook = setup()
    await waitFor(() => expect(hook.result.current.state).not.toBeNull())
    vi.useFakeTimers()
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(mocks.modal?.visible).toBe(false)
    act(() => consent.release())
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    expect(mocks.modal?.visible).toBe(true)
  })

  it("does not interrupt public deep links or authentication", async () => {
    mocks.pathname = "/liga/123"
    const hook = setup()
    await waitFor(() => expect(hook.result.current.state).not.toBeNull())
    vi.useFakeTimers()
    await act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(mocks.modal?.visible).toBe(false)
    expect(mocks.setItem).not.toHaveBeenCalled()
  })

  it("does not show an invitation or prompt again when permission was already denied permanently", async () => {
    mocks.canRequest.mockResolvedValue(false)
    const hook = setup()
    await waitFor(() => expect(hook.result.current.blockHomeTour).toBe(false))
    expect(mocks.modal?.visible).toBe(false)
    vi.useFakeTimers()
    await act(async () => {
      const pending = hook.result.current.activate()
      await vi.advanceTimersByTimeAsync(700)
      await pending
    })
    expect(mocks.settings).toHaveBeenCalledOnce()
    expect(mocks.request).not.toHaveBeenCalled()
    expect(mocks.optIn).not.toHaveBeenCalled()
    mocks.granted.mockResolvedValue(true)
    await act(async () => { mocks.appListener?.("active") })
    expect(hook.result.current.state?.granted).toBe(true)
    expect(mocks.optIn).toHaveBeenCalledOnce()
  })

  it("updates permission after a user changes it in phone settings", async () => {
    mocks.getItem.mockResolvedValue("seen")
    const hook = setup()
    await waitFor(() => expect(hook.result.current.state?.granted).toBe(false))
    mocks.granted.mockResolvedValue(true)
    mocks.optedIn.mockResolvedValue(true)
    await act(async () => { mocks.appListener?.("active") })
    expect(hook.result.current.state).toMatchObject({ granted: true, optedIn: true })
    expect(mocks.request).not.toHaveBeenCalled()
    mocks.granted.mockResolvedValue(false)
    await act(async () => { mocks.permissionListener?.() })
    expect(hook.result.current.state?.granted).toBe(false)
  })

  it("requests permission only on explicit activation and respects rejection without opening settings", async () => {
    mocks.getItem.mockResolvedValue("seen")
    const hook = setup()
    await waitFor(() => expect(hook.result.current.state).not.toBeNull())
    vi.useFakeTimers()
    await act(async () => {
      const pending = hook.result.current.activate()
      const duplicate = hook.result.current.activate()
      await vi.advanceTimersByTimeAsync(700)
      await Promise.all([pending, duplicate])
    })
    expect(mocks.request).toHaveBeenCalledExactlyOnceWith(false)
    expect(mocks.settings).not.toHaveBeenCalled()
    expect(mocks.optIn).not.toHaveBeenCalled()
    expect(hook.result.current.busy).toBe(false)
    expect(hook.result.current.blockHomeTour).toBe(false)
    expect(mocks.info).toHaveBeenCalledOnce()
  })

  it("skips the invitation on devices where notifications are already allowed", async () => {
    mocks.granted.mockResolvedValue(true)
    mocks.optedIn.mockResolvedValue(true)
    const hook = setup()
    await waitFor(() => expect(hook.result.current.blockHomeTour).toBe(false))
    expect(mocks.modal?.visible).toBe(false)
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it("does not access native permissions when the runtime is unavailable", async () => {
    mocks.initialize.mockReturnValue(false)
    const hook = setup()
    await waitFor(() => expect(hook.result.current.available).toBe(false))
    expect(hook.result.current.blockHomeTour).toBe(false)
    expect(mocks.granted).not.toHaveBeenCalled()
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it("leaves Home usable and exposes a retry when reading the permission fails", async () => {
    mocks.granted.mockRejectedValueOnce(new Error("SDK not ready"))
    const hook = setup()
    await waitFor(() => expect(hook.result.current.error).toBe(true))
    expect(hook.result.current.blockHomeTour).toBe(false)
    expect(mocks.modal?.visible).toBe(false)
    await act(async () => { await hook.result.current.refresh() })
    expect(hook.result.current.error).toBe(false)
    expect(hook.result.current.state?.granted).toBe(false)
  })
})
