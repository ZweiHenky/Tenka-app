import { useCallback } from "react"
import { ScrollView, Switch, Text, TouchableOpacity, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { router, type Href } from "expo-router"
import { useQueryClient } from "@tanstack/react-query"
import { Gap, MaxContentWidth, Pad, Radius, usePalette } from "@/constants/theme"
import type { UserRole } from "@/domain/interfaces/user"
import AdPrivacyButton from "@/features/ads/AdPrivacyButton"
import { isNearbyLeagueQuery } from "@/features/league/hooks/leagueQueryKey"
import { clearNearbyLocationSession } from "@/features/location/useNearbyLocation"
import { authClient } from "@/infrastructure/auth/client"
import CustomHeader from "@/shared/components/CustomHeader"
import ThemeSelector from "@/shared/components/ThemeSelector"
import { useNavGuard } from "@/shared/hooks/useNavGuard"
import { useNearbyLocationPreferenceStore } from "@/stores/nearbyLocationPreferenceStore"
import NotificationSettingsCard from "@/features/notification/NotificationSettingsCard"

export default function SettingsScreen() {
  const Palette = usePalette()
  const guard = useNavGuard()
  const qc = useQueryClient()
  const { data: session } = authClient.useSession()
  const role = (session?.user as { rol?: UserRole } | undefined)?.rol
  const nearbyLocationEnabled = useNearbyLocationPreferenceStore((state) => state.enabled)
  const nearbyLocationHydrated = useNearbyLocationPreferenceStore((state) => state.hasHydrated)
  const setNearbyLocationEnabled = useNearbyLocationPreferenceStore((state) => state.setEnabled)

  const handleToggleNearbyLocation = useCallback((enabled: boolean) => {
    if (!enabled) clearNearbyLocationSession()
    setNearbyLocationEnabled(enabled)
    if (!enabled) {
      qc.removeQueries({ predicate: (query) => isNearbyLeagueQuery(query.queryKey) })
    }
  }, [qc, setNearbyLocationEnabled])

  return (
    <View style={{ flex: 1, backgroundColor: Palette.black }}>
      <CustomHeader title="Configuración" />
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <View style={{ width: "100%", maxWidth: MaxContentWidth, alignSelf: "center", padding: Pad.xl, gap: Gap.lg }}>
          <View style={{ backgroundColor: Palette.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: Palette.border, padding: Pad.base }}>
            <ThemeSelector />
          </View>

          <NotificationSettingsCard />

          <View style={{ backgroundColor: Palette.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: Palette.border, padding: Pad.xl, gap: Gap.md }}>
            <Text style={{ fontSize: 12, fontWeight: "600", color: Palette.textMuted, textTransform: "uppercase", letterSpacing: 1 }}>
              Privacidad y ubicación
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.base }}>
              <View style={{ flex: 1, gap: Gap.micro }}>
                <Text style={{ color: Palette.text, fontSize: 16, fontWeight: "600" }}>Ligas cercanas</Text>
                <Text style={{ color: Palette.textMuted, fontSize: 13, lineHeight: 19 }}>
                  Usa tu ubicación aproximada para ordenar el inicio. Tenka no la guarda.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Ligas cercanas"
                value={nearbyLocationEnabled}
                disabled={!nearbyLocationHydrated}
                onValueChange={handleToggleNearbyLocation}
                trackColor={{ false: Palette.surfaceLight, true: Palette.cyanDark }}
                thumbColor={nearbyLocationEnabled ? Palette.cyan : Palette.textMuted}
                ios_backgroundColor={Palette.surfaceLight}
              />
            </View>
            <AdPrivacyButton />
          </View>

          {role === "ADMINISTRADOR" ? (
            <TouchableOpacity
              onPress={() => guard(() => router.push("/(drawer)/settings/operational-control" as Href))}
              accessibilityRole="button"
              accessibilityLabel="Abrir control operacional de billing"
              activeOpacity={0.75}
              style={{ minHeight: 72, flexDirection: "row", alignItems: "center", gap: Gap.base, backgroundColor: Palette.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: Palette.warning, padding: Pad.base }}
            >
              <View style={{ width: 44, height: 44, borderRadius: Radius.lg, backgroundColor: Palette.warning10, alignItems: "center", justifyContent: "center" }}>
                <MaterialIcons name="admin-panel-settings" size={24} color={Palette.warning} />
              </View>
              <View style={{ flex: 1, gap: Gap.micro }}>
                <Text style={{ color: Palette.text, fontSize: 16, fontWeight: "600" }}>Control operacional de billing</Text>
                <Text style={{ color: Palette.textMuted, fontSize: 13 }}>Habilita o pausa compras nuevas del ambiente actual.</Text>
              </View>
              <MaterialIcons name="chevron-right" size={24} color={Palette.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
      </ScrollView>
    </View>
  )
}
