import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { AppState, Keyboard, Platform } from "react-native"
import { useGlobalSearchParams, useSegments } from "expo-router"
import { useQuery } from "@tanstack/react-query"
import { useTourGuide } from "@wrack/react-native-tour-guide"
import { authClient } from "@/infrastructure/auth/client"
import { env } from "@/infrastructure/config/env"
import { adFreeApi, adFreeKey, adsAreSuppressed } from "@/features/billing/ad-free"
import { useAdCoverage } from "@/features/billing/hooks/useAdCoverage"
import { useLeague } from "@/features/league/hooks/useLeagues"
import { adUnitsForPlatform, bannerRoute, InterstitialBudget, managementActionRoute, shouldUseLiveAds, type AdOpportunity } from "./policy"
import { discardInterstitial, initializeAds, openAdPrivacy, prepareInterstitial, showInterstitial, type AdsSdk } from "./native"
import { AdsContext } from "./context"
import { ADS_ENABLED } from "./config"
import { useNativePresentation } from "@/shared/hooks/useNativePresentation"
import { nativePresentation } from "@/shared/utils/native-presentation"

export function AdsProvider({ children }: { children: ReactNode }) {
  const supported = adUnitsForPlatform(Platform.OS) !== null
  const nativeWindow = useNativePresentation()
  const initializing = useRef(false)
  const { isActive: tourActive } = useTourGuide()
  const blockers = useRef(new Set<symbol>())
  const [blocked, setBlocked] = useState(false)
  const blockPresentation = useCallback(() => {
    const key = Symbol()
    blockers.current.add(key)
    setBlocked(true)
    return () => { blockers.current.delete(key); setBlocked(blockers.current.size > 0) }
  }, [])
  const segments = useSegments()
  const params = useGlobalSearchParams<{ id?: string }>()
  const route = segments.join("/")
  const publicLeague = route === "(public)/liga/[id]"
  const { data: session, isPending } = authClient.useSession()
  const user = session?.user as { id: string; rol?: string } | undefined
  const organizer = user?.rol === "LIGA"
  const account = useQuery({
    queryKey: adFreeKey(user?.id), queryFn: adFreeApi.state,
    enabled: ADS_ENABLED && supported && organizer && !isPending,
    staleTime: 15_000, refetchInterval: ADS_ENABLED && supported && organizer ? 60_000 : false,
  })
  const league = useLeague(publicLeague ? params.id ?? "" : "", ADS_ENABLED && supported && publicLeague)
  const accountCoverage = account.data?.management?.code === "PLAN_1"
    ? { adsSuppressed: true, validUntil: account.data.management.paidUntil } : undefined
  const accountSuppressed = useAdCoverage(accountCoverage)
  const leagueSuppressed = useAdCoverage(league.data?.adCoverage)
  const accountKnown = !isPending && (!organizer || account.isSuccess)
  const allowed = ADS_ENABLED && supported && accountKnown && user?.rol !== "ADMINISTRADOR" && !accountSuppressed
    && (!publicLeague || (league.isSuccess && !!league.data.adCoverage && !leagueSuppressed))
  const presentationBlocked = blocked || tourActive || !!nativeWindow
  const bannerAllowed = allowed && !presentationBlocked && bannerRoute(segments)
  const live = shouldUseLiveAds(env.APP_ENV, process.env.EXPO_PUBLIC_ADMOB_LIVE_ADS, __DEV__)
  const [sdk, setSdk] = useState<AdsSdk | null>(null)
  const [privacyVersion, setPrivacyVersion] = useState(0)
  const [budget] = useState(() => new InterstitialBudget(Date.now()))
  const inFlight = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; discardInterstitial() }
  }, [])
  // Always recheck the latest session/route/deadlines immediately before presentation.
  const latest = useRef({ allowed, route, presentationBlocked, userId: user?.id, accountCoverage, leagueCoverage: league.data?.adCoverage })
  useEffect(() => { latest.current = { allowed, route, presentationBlocked, userId: user?.id, accountCoverage, leagueCoverage: league.data?.adCoverage } })
  const refetchAccount = account.refetch
  const refetchLeague = league.refetch

  useEffect(() => {
    if (sdk || !bannerAllowed || nativePresentation.getSnapshot() || blockers.current.size > 0 || initializing.current) return
    initializing.current = true
    void nativePresentation.run("ad-consent", initializeAds)
      .then((value) => { if (mounted.current && latest.current.allowed) setSdk(value) })
      .catch(() => { /* A competing native window must not block navigation. */ })
      .finally(() => { initializing.current = false })
  }, [sdk, bannerAllowed, privacyVersion])

  useEffect(() => {
    if (!allowed) { discardInterstitial(); return }
    if (sdk) prepareInterstitial(sdk, live)
  }, [allowed, sdk, live])

  useEffect(() => {
    if (!ADS_ENABLED || !supported) return
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        if (organizer) void refetchAccount()
        if (publicLeague) void refetchLeague()
      }
    })
    return () => subscription.remove()
  }, [supported, organizer, publicLeague, refetchAccount, refetchLeague])

  const opportunity = useCallback(async (kind: AdOpportunity) => {
    const current = latest.current
    if (!current.allowed || !sdk || inFlight.current) return
    if (kind === "public-tab" ? current.route !== "(public)/liga/[id]" : !managementActionRoute(current.route.split("/"))) return
    if (!budget.opportunity(Date.now())) { prepareInterstitial(sdk, live); return }
    inFlight.current = true
    try {
      // Let successful operations clear their busy state, keyboard and modal before presenting.
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      const fresh = latest.current
      if (!mounted.current || !fresh.allowed || fresh.presentationBlocked || blockers.current.size > 0 || fresh.route !== current.route || fresh.userId !== current.userId || Keyboard.isVisible()
        || adsAreSuppressed(fresh.accountCoverage)
        || (kind === "public-tab" && adsAreSuppressed(fresh.leagueCoverage))) return
      await nativePresentation.run("interstitial", () => showInterstitial(() => budget.didShow(Date.now())))
    } catch {
      // Advertising must never turn a committed operation into an apparent failure.
    } finally {
      inFlight.current = false
      if (mounted.current && latest.current.allowed) prepareInterstitial(sdk, live)
    }
  }, [sdk, live, budget])

  const privacy = useCallback(async () => {
    if (!ADS_ENABLED || !supported) return
    const release = blockPresentation()
    setSdk(null)
    try { await nativePresentation.run("ad-privacy", openAdPrivacy) } finally { release(); setPrivacyVersion((value) => value + 1) }
  }, [blockPresentation, supported])

  return <AdsContext.Provider value={{ sdk, live, bannerAllowed, opportunity, privacy, blockPresentation }}>{children}</AdsContext.Provider>
}
