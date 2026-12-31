import { Platform, Pressable, Text } from "react-native"
import { usePalette } from "@/constants/theme"
import { useToast } from "@/shared/components/Toast"
import { useAds } from "./context"
import { ADS_ENABLED } from "./config"
import { adUnitsForPlatform } from "./policy"

export default function AdPrivacyButton() {
  const Palette = usePalette()
  const { privacy } = useAds()
  const toast = useToast()
  if (!ADS_ENABLED || !adUnitsForPlatform(Platform.OS)) return null
  return <Pressable accessibilityRole="button" onPress={() => {
    void privacy().catch(() => toast.info("Las opciones de privacidad de anuncios no están disponibles en este momento."))
  }} style={{ minHeight: 48, justifyContent: "center", padding: 12 }}>
    <Text style={{ color: Palette.cyan }}>Privacidad de anuncios</Text>
  </Pressable>
}
