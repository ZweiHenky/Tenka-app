export const ANDROID_AD_UNITS = {
  banner: "ca-app-pub-3582580400603793/6594267770",
  interstitial: "ca-app-pub-3582580400603793/9958797718",
} as const

export const IOS_AD_UNITS = {
  banner: "ca-app-pub-3582580400603793/1346588171",
  interstitial: "ca-app-pub-3582580400603793/9532586995",
} as const

export function adUnitsForPlatform(platform: string) {
  if (platform === "android") return ANDROID_AD_UNITS
  if (platform === "ios") return IOS_AD_UNITS
  return null
}

export function shouldUseLiveAds(appEnv: string, optedIn: string | undefined, development: boolean) {
  return appEnv === "production" && optedIn === "true" && !development
}

export type AdOpportunity = "management-success" | "public-tab"

/** One budget for the entire application, including public tabs and management. */
export class InterstitialBudget {
  private opportunities = 0
  private shown = 0
  private lastShown: number | null = null
  constructor(private readonly startedAt: number) {}

  opportunity(now: number) {
    this.opportunities += 1
    return this.shown < 3 && this.opportunities >= 3 && now - this.startedAt >= 120_000
      && (this.lastShown === null || now - this.lastShown >= 300_000)
  }

  didShow(now: number) {
    this.shown += 1
    this.lastShown = now
  }
}

export function bannerRoute(segments: readonly string[]): boolean {
  const route = segments.join("/")
  return [
    "(drawer)", "(drawer)/index", "(drawer)/team", "(drawer)/team/index", "(drawer)/team/[id]",
    "(public)/liga/[id]", "(public)/equipo/[id]",
  ].includes(route)
}

export function managementActionRoute(segments: readonly string[]): boolean {
  return [
    "(drawer)/team/team-form", "(drawer)/leagues/league-form",
    "(drawer)/leagues/[id]/division-form", "(drawer)/leagues/[id]/divisions/[divisionId]",
  ].includes(segments.join("/"))
}
