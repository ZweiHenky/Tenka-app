import { describe, expect, it, vi } from "vitest"
import { adsAreSuppressed } from "./ad-free"
vi.mock("@/infrastructure/api/client", () => ({ api: {} }))

describe("server-issued ad coverage", () => {
  const until = "2026-11-10T12:00:00Z"
  it("accepts only affirmative, unexpired backend coverage", () => {
    expect(adsAreSuppressed({ adsSuppressed: true, validUntil: until }, Date.parse(until) - 1)).toBe(true)
    expect(adsAreSuppressed({ adsSuppressed: true, validUntil: until }, Date.parse(until))).toBe(false)
    expect(adsAreSuppressed({ adsSuppressed: false, validUntil: until }, Date.parse(until) - 1)).toBe(false)
    expect(adsAreSuppressed({ adsSuppressed: true, validUntil: null })).toBe(false)
    expect(adsAreSuppressed(undefined)).toBe(false)
  })
})
