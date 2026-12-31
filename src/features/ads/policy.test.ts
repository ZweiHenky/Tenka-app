import { describe, expect, it } from "vitest"
import { adUnitsForPlatform, bannerRoute, InterstitialBudget, managementActionRoute, shouldUseLiveAds } from "./policy"

describe("Mobile advertising policy", () => {
  it("keeps Apple and Google ad units separate and excludes unsupported platforms", () => {
    expect(adUnitsForPlatform("ios")).toEqual({
      banner: "ca-app-pub-3582580400603793/1346588171", interstitial: "ca-app-pub-3582580400603793/9532586995",
    })
    expect(adUnitsForPlatform("android")).toEqual({
      banner: "ca-app-pub-3582580400603793/6594267770", interstitial: "ca-app-pub-3582580400603793/9958797718",
    })
    expect(adUnitsForPlatform("web")).toBeNull()
  })
  it("requires production and explicit opt-in; release preview binaries still use test ads", () => {
    expect(shouldUseLiveAds("preview", "true", false)).toBe(false)
    expect(shouldUseLiveAds("local", "true", false)).toBe(false)
    expect(shouldUseLiveAds("production", undefined, false)).toBe(false)
    expect(shouldUseLiveAds("production", "true", true)).toBe(false)
    expect(shouldUseLiveAds("production", "true", false)).toBe(true)
  })

  it("shares a time/quantity budget across all opportunities and counts only displayed ads", () => {
    const budget = new InterstitialBudget(0)
    expect(budget.opportunity(1_000)).toBe(false)
    expect(budget.opportunity(120_000)).toBe(false)
    expect(budget.opportunity(120_000)).toBe(true)
    // Inventory was unavailable: the next eligible action is allowed, not auto-shown later.
    expect(budget.opportunity(121_000)).toBe(true)
    budget.didShow(121_000)
    expect(budget.opportunity(420_999)).toBe(false)
    expect(budget.opportunity(421_000)).toBe(true)
    budget.didShow(421_000)
    expect(budget.opportunity(721_000)).toBe(true)
    budget.didShow(721_000)
    expect(budget.opportunity(99_000_000)).toBe(false)
  })

  it.each([
    ["(drawer)", "leagues", "league-form"],
    ["(drawer)", "leagues", "[id]", "division-form"],
    ["(drawer)", "team", "team-form"],
    ["(public)", "arbitro", "index"],
    ["(drawer)", "leagues", "[id]", "divisions", "[divisionId]", "partidos", "[partidoId]"],
    ["(drawer)", "account", "billing"],
    ["(auth)", "sign-in"],
  ])("excludes forms, scoring and billing from banners: %j", (...segments) => {
    expect(bannerRoute(segments)).toBe(false)
  })

  it("allows only explicit management completion sites, not arbitrary mutations", () => {
    expect(managementActionRoute(["(drawer)", "team", "team-form"])).toBe(true)
    expect(managementActionRoute(["(public)", "arbitro", "index"])).toBe(false)
    expect(managementActionRoute(["(drawer)", "account", "billing"])).toBe(false)
    expect(bannerRoute(["(public)", "liga", "[id]"])).toBe(true)
    expect(bannerRoute(["(drawer)"])).toBe(true)
  })
})
