import { useEffect, useRef, useState } from "react"
import { AppState, Platform, Pressable, Text, View } from "react-native"
import type { BannerAd } from "react-native-google-mobile-ads"
import { useIsFocused, usePathname } from "expo-router"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"
import { useAds } from "./context"
import { adUnitsForPlatform } from "./policy"
import type { AdsSdk } from "./native"

export default function AdBanner() {
  const { sdk, live, bannerAllowed, privacy } = useAds()
  const pathname = usePathname()
  const focused = useIsFocused()
  if (!sdk || !bannerAllowed || !focused) return null
  return <BannerSlot key={pathname} sdk={sdk} live={live} privacy={privacy} />
}

function BannerSlot({ sdk, live, privacy }: { sdk: AdsSdk; live: boolean; privacy: () => Promise<void> }) {
  const Palette = usePalette()
  const banner = useRef<BannerAd>(null)
  const [failed, setFailed] = useState(false)
  const [width, setWidth] = useState(0)
  const units = adUnitsForPlatform(Platform.OS)
  useEffect(() => {
    if (Platform.OS !== "ios") return
    // iOS can terminate the banner's WKWebView while the app is suspended.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") banner.current?.load()
    })
    return () => subscription.remove()
  }, [])
  if (failed || !units) return null
  return (
    <View style={{ width: "100%", padding: Pad.md, gap: Gap.sm, borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.border, backgroundColor: Palette.surface }}>
      <Text style={{ color: Palette.textMuted, fontFamily: Fonts.medium, fontSize: 10, letterSpacing: 0.6, textTransform: "uppercase" }}>Publicidad</Text>
      <View onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))} style={{ alignItems: "center", width: "100%" }}>
        {width > 0 ? <sdk.BannerAd ref={banner} key={width} unitId={live ? units.banner : sdk.TestIds.ADAPTIVE_BANNER}
          size={sdk.BannerAdSize.INLINE_ADAPTIVE_BANNER} width={width} maxHeight={120} onAdFailedToLoad={() => setFailed(true)} /> : null}
      </View>
      <Pressable accessibilityRole="button" onPress={() => { void privacy().catch(() => undefined) }}
        style={{ minHeight: 32, alignSelf: "flex-start", justifyContent: "center" }}>
        <Text style={{ fontSize: 11, color: Palette.textMuted }}>Privacidad de anuncios</Text>
      </Pressable>
    </View>
  )
}
