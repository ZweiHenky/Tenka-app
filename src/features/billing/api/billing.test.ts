import { beforeEach, describe, expect, it, vi } from "vitest"
import { billingApi } from "./billing"

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
}))

vi.mock("@/infrastructure/api/client", () => ({
  api: { get: mocks.get, post: mocks.post, put: mocks.put },
}))

describe("billingApi", () => {
  beforeEach(() => vi.clearAllMocks())

  it("gets and unwraps the authenticated billing state", async () => {
    const state = { role: "LIGA", revenueCatAppUserId: "billing-1", purchasesEnabled: false }
    mocks.get.mockResolvedValue({ data: { success: true, data: state } })

    await expect(billingApi.getState()).resolves.toEqual(state)
    expect(mocks.get).toHaveBeenCalledWith("/api/billing/state")
  })

  it("bootstraps without sending client-controlled identity or body", async () => {
    const state = { role: "LIGA", revenueCatAppUserId: "billing-1", purchasesEnabled: false }
    mocks.post.mockResolvedValue({ data: { success: true, data: state } })

    await expect(billingApi.bootstrap()).resolves.toEqual(state)
    expect(mocks.post).toHaveBeenCalledWith("/api/billing/bootstrap")
  })

  it("gets and unwraps the billing operational control", async () => {
    const control = {
      environment: "PREVIEW",
      mode: "PURCHASES_PAUSED",
      reason: "Initial rollout pause",
      changedAt: "2026-10-02T20:00:00.000Z",
      version: 1,
    }
    mocks.get.mockResolvedValue({ data: { success: true, data: control } })

    await expect(billingApi.getOperationalControl()).resolves.toEqual(control)
    expect(mocks.get).toHaveBeenCalledWith("/api/billing/admin/operational-control")
  })

  it("updates operational control with an idempotency key", async () => {
    const input = {
      mode: "ENABLED" as const,
      reason: "Closed Google Play sandbox test",
      expectedVersion: 1,
    }
    const control = { ...input, environment: "PREVIEW", changedAt: "2026-10-02T20:00:00.000Z", version: 2 }
    mocks.put.mockResolvedValue({ data: { success: true, data: control } })

    await expect(billingApi.updateOperationalControl(input)).resolves.toEqual(control)
    expect(mocks.put).toHaveBeenCalledWith(
      "/api/billing/admin/operational-control",
      input,
      { headers: { "Idempotency-Key": expect.stringMatching(/^operational-control-[A-Za-z0-9-]+$/) } },
    )
  })

  it("propagates API failures", async () => {
    const error = new Error("request failed")
    mocks.get.mockRejectedValue(error)

    await expect(billingApi.getState()).rejects.toBe(error)
  })
})
