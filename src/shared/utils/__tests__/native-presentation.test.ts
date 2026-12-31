import { afterEach, describe, expect, it, vi } from "vitest"
import { createNativePresentationCoordinator } from "../native-presentation"

afterEach(() => vi.useRealTimers())

describe("exclusive native presentations", () => {
  it("does not let consent, a tutorial or a purchase race for the same native presenter", () => {
    const gate = createNativePresentationCoordinator()
    const tour = gate.acquire("tour")!
    expect(gate.acquire("ad-consent")).toBeNull()
    expect(gate.acquire("purchase")).toBeNull()
    tour.release()
    const purchase = gate.acquire("purchase")!
    tour.release() // A stale cleanup cannot release the new owner.
    expect(gate.getSnapshot()?.token).toBe(purchase.token)
    purchase.release()
    expect(gate.getSnapshot()).toBeNull()
  })

  it("retains ownership until native dismissal settles, even when an operation rejects", async () => {
    vi.useFakeTimers()
    const gate = createNativePresentationCoordinator()
    await expect(gate.run("ad-consent", async () => { throw new Error("native failure") })).rejects.toThrow("native failure")
    expect(gate.acquire("tour")).toBeNull()
    await vi.advanceTimersByTimeAsync(350)
    expect(gate.getSnapshot()).toBeNull()
    const purchase = gate.acquire("purchase")!
    purchase.releaseAfterDismissal()
    purchase.releaseAfterDismissal()
    await vi.advanceTimersByTimeAsync(350)
    expect(gate.getSnapshot()).toBeNull()
  })

  it("rejects competing explicit actions without executing them later", async () => {
    const gate = createNativePresentationCoordinator()
    const consent = gate.acquire("ad-consent")!
    const operation = vi.fn()
    await expect(gate.run("purchase", operation)).rejects.toThrow("ventana actual")
    consent.release()
    expect(operation).not.toHaveBeenCalled()
  })
})
