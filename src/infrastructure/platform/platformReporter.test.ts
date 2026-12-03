import { describe, expect, it, vi } from "vitest"
import { createPlatformReporter, mobilePlatform } from "./platformReporter"

const DAY = 86_400_000
function setup() {
  let now = DAY * 10
  const values = new Map<string, string>()
  const storage = { getItem: vi.fn(async (key: string) => values.get(key) ?? null), setItem: vi.fn(async (key: string, value: string) => { values.set(key, value) }) }
  const send = vi.fn().mockResolvedValue(undefined)
  const controller = new AbortController()
  const options = { userId: "user-a", platform: "ANDROID" as const, signal: controller.signal, storage, send, now: () => now }
  return { options, send, storage, controller, values, advance: (ms: number) => { now += ms } }
}

describe("platform reporter", () => {
  it("reports only native mobile platforms", () => {
    expect(mobilePlatform("ios")).toBe("IOS")
    expect(mobilePlatform("android")).toBe("ANDROID")
    expect(mobilePlatform("web")).toBeNull()
    expect(mobilePlatform("windows")).toBeNull()
  })

  it("deduplicates concurrent opens, survives restarts, and reports again after 24h", async () => {
    const s = setup()
    const report = createPlatformReporter(s.options)
    await Promise.all([report(), report(), report()])
    await createPlatformReporter(s.options)()
    expect(s.send).toHaveBeenCalledTimes(1)
    s.advance(DAY)
    await report()
    expect(s.send).toHaveBeenCalledTimes(2)
  })

  it("keeps acknowledgments separate per account and platform", async () => {
    const s = setup()
    await createPlatformReporter(s.options)()
    await createPlatformReporter({ ...s.options, userId: "user-b" })()
    await createPlatformReporter({ ...s.options, platform: "IOS" })()
    expect(s.send).toHaveBeenCalledTimes(3)
    expect(s.values.size).toBe(3)
  })

  it("does not acknowledge failed requests and retries on a later foreground", async () => {
    const s = setup()
    s.send.mockRejectedValueOnce(new Error("offline"))
    const report = createPlatformReporter(s.options)
    await report()
    await report()
    expect(s.send).toHaveBeenCalledTimes(1)
    expect(s.storage.setItem).not.toHaveBeenCalled()
    s.advance(60_000)
    await report()
    expect(s.send).toHaveBeenCalledTimes(2)
    expect(s.storage.setItem).toHaveBeenCalledOnce()
  })

  it("cancels pending account work before sending when the session changes", async () => {
    const s = setup()
    s.storage.getItem.mockImplementationOnce(async () => { s.controller.abort(); return null })
    await createPlatformReporter(s.options)()
    expect(s.send).not.toHaveBeenCalled()
  })

  it("does not store success after a request is aborted", async () => {
    const s = setup()
    s.send.mockImplementationOnce(async () => { s.controller.abort() })
    await createPlatformReporter(s.options)()
    expect(s.storage.setItem).not.toHaveBeenCalled()
  })

  it("still works and throttles in memory if local storage fails", async () => {
    const s = setup()
    s.storage.getItem.mockRejectedValue(new Error("unavailable"))
    s.storage.setItem.mockRejectedValue(new Error("unavailable"))
    const report = createPlatformReporter(s.options)
    await report()
    await report()
    expect(s.send).toHaveBeenCalledOnce()
  })
})
