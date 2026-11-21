import { Pressable, Text, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Fonts, Gap, Pad, usePalette, Radius } from "@/constants/theme"
import type { BillingState } from "../types"
import { billingAccessLabel, billingIntervalLabel, billingMigrationAccessNotice, subscriptionManagementActionLabel } from "../utils/billing-display"

interface Props {
  state: BillingState
  testMode: boolean
  canChange: boolean
  changeOpen: boolean
  onChange: () => void
  onManage: () => void
}

export default function BillingPlanCard({ state, testMode, canChange, changeOpen, onChange, onManage }: Props) {
  const Palette = usePalette()
  const management = state.subscriptionManagement
  const paid = state.effectiveAccess === "PAID"
  const grace = state.effectiveAccess === "LOCAL_GRACE"
  const unlimited = state.effectiveAccess === "ADMIN"
  const interval = management?.billingInterval
  return (
    <View style={{ backgroundColor: Palette.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: Palette.border, padding: Pad.lg, gap: Gap.base }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 13 }}>Tu plan</Text>
        {testMode ? <Text style={{ color: Palette.textMuted, fontFamily: Fonts.medium, fontSize: 11 }}>Entorno de prueba</Text> : null}
        {paid || grace ? <Text style={{ color: grace ? Palette.warning : Palette.success, fontFamily: Fonts.semiBold, fontSize: 12 }}>{grace ? "Revisa tu pago" : "Activo"}</Text> : null}
      </View>
      <View style={{ gap: Gap.sm }}>
        <Text style={{ color: Palette.text, fontFamily: Fonts.display, fontSize: 25 }}>
          {paid || grace ? `${state.effectiveCapacity} divisiones` : billingAccessLabel(state.effectiveAccess)}
        </Text>
        {paid || grace ? (
          <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 14 }}>
            {interval ? `${billingIntervalLabel(interval)} · ` : ""}Hasta {state.limits.leagues ?? state.effectiveCapacity} ligas
          </Text>
        ) : state.effectiveAccess === "FREE" && state.role === "LIGA" ? (
          <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 14 }}>1 liga y 1 división incluidas</Text>
        ) : unlimited ? <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 14 }}>Acceso administrativo sin límites</Text> : null}
        {state.effectiveAccess === "MIGRATION" ? <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20 }}>
          {billingMigrationAccessNotice(state.effectiveCapacity, state.migrationDeadline, state.migrationPaused)}
        </Text> : null}
        {grace ? <Text style={{ color: Palette.warning, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20 }}>Conservas temporalmente tu acceso. Revisa el método de pago en tu tienda.</Text> : null}
        {management?.willRenew === false ? <Text style={{ color: Palette.warning, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20 }}>Renovación desactivada. Conservas tu plan hasta que termine el periodo pagado.</Text>
          : paid && management?.willRenew === true ? <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>Renovación automática activada</Text> : null}
      </View>
      {canChange ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: changeOpen }} onPress={onChange}
        style={{ minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Gap.sm, borderRadius: Radius.md, backgroundColor: Palette.cyan }}>
        <Text style={{ color: Palette.onAccent, fontFamily: Fonts.semiBold, fontSize: 14 }}>{changeOpen ? "Cerrar cambio de plan" : "Cambiar plan"}</Text>
        <MaterialIcons name={changeOpen ? "expand-less" : "swap-horiz"} size={20} color={Palette.onAccent} />
      </Pressable> : null}
      {management ? <Pressable accessibilityRole="link" onPress={onManage}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Gap.md, borderTopWidth: 1, borderTopColor: Palette.border, paddingTop: Pad.sm }}>
        <View style={{ flex: 1, gap: Gap.micro }}>
          <Text style={{ color: Palette.cyan, fontFamily: Fonts.medium, fontSize: 13 }}>{subscriptionManagementActionLabel(management.store)}</Text>
          <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>Pagos y cancelación</Text>
        </View>
        <MaterialIcons name="open-in-new" size={18} color={Palette.cyan} />
      </Pressable> : null}
    </View>
  )
}
