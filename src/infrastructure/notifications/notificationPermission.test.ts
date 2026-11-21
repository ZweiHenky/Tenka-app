import { describe, expect, it, vi } from "vitest"
import { activateNotificationPermission, ensureNotificationPermission, shouldInviteNotifications } from "./notificationPermission"

describe("notification permission", () => {
  it("does not prompt when permission is already granted", async () => {
    const requestPermission = vi.fn()

    await expect(ensureNotificationPermission({
      getPermission: vi.fn().mockResolvedValue(true),
      requestPermission,
    })).resolves.toBe(true)

    expect(requestPermission).not.toHaveBeenCalled()
  })

  it("returns the permission prompt result when permission is missing", async () => {
    await expect(ensureNotificationPermission({
      getPermission: vi.fn().mockResolvedValue(false),
      requestPermission: vi.fn().mockResolvedValue(false),
    })).resolves.toBe(false)
  })
})

describe("first-open invitation", () => {
  it("invites only a new installation whose system permission can still be requested", () => {
    const missing = { granted: false, canRequest: true, optedIn: false }
    expect(shouldInviteNotifications(false, missing)).toBe(true)
    expect(shouldInviteNotifications(true, missing)).toBe(false)
    expect(shouldInviteNotifications(false, { ...missing, granted: true })).toBe(false)
    expect(shouldInviteNotifications(false, { ...missing, canRequest: false })).toBe(false)
  })
})

describe("notification activation", () => {
  function setup(granted: boolean, canRequest: boolean) {
    return {
      getState: vi.fn().mockResolvedValue({ granted, canRequest, optedIn: false }),
      requestPermission: vi.fn().mockResolvedValue(true),
      openSettings: vi.fn().mockResolvedValue(undefined),
      optIn: vi.fn(),
    }
  }

  it("reactivates an opted-out subscription without asking for an already granted permission", async () => {
    const input = setup(true, false)
    await expect(activateNotificationPermission(input)).resolves.toBe("enabled")
    expect(input.optIn).toHaveBeenCalledOnce()
    expect(input.requestPermission).not.toHaveBeenCalled()
    expect(input.openSettings).not.toHaveBeenCalled()
  })

  it("opens phone settings when the system cannot show another prompt", async () => {
    const input = setup(false, false)
    await expect(activateNotificationPermission(input)).resolves.toBe("settings")
    expect(input.openSettings).toHaveBeenCalledOnce()
    expect(input.requestPermission).not.toHaveBeenCalled()
    expect(input.optIn).not.toHaveBeenCalled()
  })

  it("does not opt in or send users to settings after they reject the native prompt", async () => {
    const input = setup(false, true)
    input.requestPermission.mockResolvedValue(false)
    await expect(activateNotificationPermission(input)).resolves.toBe("denied")
    expect(input.optIn).not.toHaveBeenCalled()
    expect(input.openSettings).not.toHaveBeenCalled()
  })

  it("opts in only after the system grants permission", async () => {
    const input = setup(false, true)
    await expect(activateNotificationPermission(input)).resolves.toBe("enabled")
    expect(input.requestPermission.mock.invocationCallOrder[0]).toBeLessThan(input.optIn.mock.invocationCallOrder[0])
  })
})
