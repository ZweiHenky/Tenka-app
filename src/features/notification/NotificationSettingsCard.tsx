import { ActivityIndicator, Linking, Text, TouchableOpacity, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"
import { useToast } from "@/shared/components/Toast"
import { useNotificationPermission } from "./NotificationPermissionProvider"
import TeamResultsSetting from "./TeamResultsSetting"

export default function NotificationSettingsCard() {
  const Palette = usePalette()
  const toast = useToast()
  const { available, state, error, busy, activate, refresh } = useNotificationPermission()
  const enabled = !!state?.granted && state.optedIn
  const loading = available === null || (available && !state && !error)
  const label = error ? "No pudimos consultar el permiso" : loading ? "Consultando permiso…" : !available ? "No disponibles en esta versión" : enabled ? "Activadas" : "Desactivadas"
  const openSettings = () => {
    void Linking.openSettings().catch(() => toast.error("No se pudieron abrir los ajustes del teléfono."))
  }

  return (
    <View style={{ backgroundColor: Palette.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: Palette.border, padding: Pad.lg, gap: Gap.base }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.md }}>
        <View style={{ width: 40, height: 40, borderRadius: Radius.lg, backgroundColor: Palette.cyan10, alignItems: "center", justifyContent: "center" }}>
          <MaterialIcons name="notifications-none" size={23} color={Palette.cyan} />
        </View>
        <View style={{ flex: 1, gap: Gap.micro }}>
          <Text accessibilityRole="header" style={{ color: Palette.text, fontSize: 16, fontFamily: Fonts.semiBold }}>Notificaciones</Text>
          <Text accessibilityLiveRegion="polite" style={{ color: enabled && !error ? Palette.success : Palette.textMuted, fontSize: 13, fontFamily: Fonts.medium }}>{label}</Text>
        </View>
        {loading ? <ActivityIndicator color={Palette.cyan} /> : null}
      </View>
      <Text style={{ color: Palette.textSecondary, fontSize: 13, lineHeight: 20, fontFamily: Fonts.sans }}>
        {available === false
          ? "Las notificaciones requieren la app nativa de Tenka con el servicio de notificaciones configurado."
          : "Recibe avisos de jornadas y actualizaciones. Usa “Notificarme” en una división para elegir cuáles seguir; activar el permiso no te suscribe a todas."}
      </Text>
      {available && enabled && <TeamResultsSetting />}
      {available && !loading ? (
        <TouchableOpacity
          accessibilityRole="button"
          disabled={busy}
          onPress={error ? () => { void refresh() } : enabled ? openSettings : () => { void activate() }}
          style={{ minHeight: 48, padding: Pad.md, borderRadius: Radius.md, backgroundColor: Palette.cyan10, borderWidth: 1, borderColor: Palette.cyanDark, alignItems: "center", justifyContent: "center", opacity: busy ? 0.5 : 1 }}
        >
          {busy ? <ActivityIndicator color={Palette.cyan} /> : (
            <Text style={{ color: Palette.cyan, fontSize: 14, fontFamily: Fonts.semiBold, textAlign: "center" }}>
              {error ? "Reintentar" : enabled || (state && !state.granted && !state.canRequest) ? "Abrir ajustes del teléfono" : "Activar notificaciones"}
            </Text>
          )}
        </TouchableOpacity>
      ) : null}
    </View>
  )
}
