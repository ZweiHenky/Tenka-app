import { AxiosError, CanceledError } from "axios"
import { afterEach, describe, expect, it, vi } from "vitest"
import { api } from "./client"
vi.mock("@/infrastructure/auth/client", () => ({ authClient: { getCookie: () => "" } }))
afterEach(() => vi.restoreAllMocks())

describe("transport cancellation logging", () => {
  it("rejects intentional aborts without reporting a network outage", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    await expect(api.put("/api/users/me/platform", {}, {
      adapter: async () => { throw new CanceledError("canceled") },
    })).rejects.toMatchObject({ code: "ERR_CANCELED" })
    expect(warn).not.toHaveBeenCalled()
  })
  it("still reports real transport errors", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    await expect(api.get("/api/billing/ad-free", {
      adapter: async () => { throw new AxiosError("Network Error", "ERR_NETWORK") },
    })).rejects.toMatchObject({ code: "ERR_NETWORK" })
    expect(warn).toHaveBeenCalledWith("[API transport]", expect.objectContaining({ code: "ERR_NETWORK" }))
  })
})
