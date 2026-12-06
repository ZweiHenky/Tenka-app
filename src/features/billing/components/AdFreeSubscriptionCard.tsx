import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ActivityIndicator, Linking, Platform, Pressable, Share, Text, View } from "react-native"
import Constants from "expo-constants"
import { env } from "@/infrastructure/config/env"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"
import { revenueCatClient } from "@/infrastructure/billing/revenueCatNative"
import { loadDiagnosedPrice, PriceDiagnosticError } from "@/infrastructure/billing/priceDiagnostic"
import { useAdFree } from "../hooks/useAdFree"
import { useAdCoverage } from "../hooks/useAdCoverage"
import { useToast } from "@/shared/components/Toast"
import LeaguePlanSelection from "./LeaguePlanSelection"

export default function AdFreeSubscriptionCard({ userId, organizer }: { userId?: string; organizer: boolean }) {
  const Palette = usePalette()
  const toast = useToast()
  const subscription = useAdFree(userId, organizer)
  const state = subscription.data
  const [helpOpen, setHelpOpen] = useState(false)
  const [diagnosticOpen, setDiagnosticOpen] = useState(false)
  const [operationLabel, setOperationLabel] = useState<string | null>(null)
  const store = Platform.OS === "ios" ? "APPLE" : Platform.OS === "android" ? "GOOGLE" : null
  const selection = store ? state?.catalog?.products[store] : undefined
  const prices = useQuery({
    queryKey: ["billing", "ad-free-price", userId, state?.billingAccountId, state?.catalog?.version, store],
    enabled: organizer && !!state?.enabled && !!state.billingAccountId && !!selection,
    queryFn: () => loadDiagnosedPrice({
      selection: selection!,
      context: `Plataforma: ${Platform.OS}; ambiente: ${env.APP_ENV}; versión: ${Constants.expoConfig?.version ?? "desconocida"}; build iOS: ${Constants.platform?.ios?.buildNumber ?? "desconocida"}`,
      attach: () => revenueCatClient.attach(state!.billingAccountId!),
      getOfferings: () => revenueCatClient.getOfferings(state!.billingAccountId!),
      getProducts: () => revenueCatClient.getDiagnosticProducts(state!.billingAccountId!, selection!.productIdentifier),
      getStorefront: () => revenueCatClient.getDiagnosticStorefront(state!.billingAccountId!),
    }),
    staleTime: 5 * 60_000,
  })
  const active = useAdCoverage({ adsSuppressed: state?.management?.code === "PLAN_1", validUntil: state?.management?.paidUntil ?? null })
  const priceUnavailable = prices.isError || !selection || !state?.enabled || !state?.billingAccountId
  const diagnostic = prices.error instanceof PriceDiagnosticError ? prices.error.report
    : `Diagnóstico de precio v1\nEtapa: BACKEND_STATE\nPlataforma: ${Platform.OS}; ambiente: ${env.APP_ENV}\nBilling habilitado: ${!!state?.enabled}\nIdentidad disponible: ${!!state?.billingAccountId}\nProducto configurado: ${!!selection}\nConsulta con error: ${!!prices.isError}`
  const canPurchase = state?.catalog?.planCode === "PLAN_1" && !!state.enabled && !!state.purchasesEnabled && !!prices.data && !prices.isError && !!store && !state.activeAttempt && !active && !state.verificationBlocked && !subscription.isError
  const canRestore = !!state?.enabled && !!store && !state.activeAttempt
  const perform = async (action: () => Promise<unknown>, label: string, reportStatus: boolean) => {
    setOperationLabel(label)
    try {
      await action()
      if (reportStatus) toast.info("Estado actualizado. Consulta tu plan actual; si la compra sigue pendiente, toca Verificar compra.")
    } catch {
      toast.error(reportStatus ? "No pudimos completar la operación. Verifica tu compra antes de volver a intentarlo." : "No pudimos completar la operación. Inténtalo de nuevo.")
    } finally { setOperationLabel(null) }
  }
  const busy = subscription.busy || !!operationLabel
  const card = { padding: Pad.lg, gap: Gap.md, borderRadius: Radius.xl, backgroundColor: Palette.surface, borderWidth: 1, borderColor: Palette.border }
  const body = { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 22, color: Palette.textSecondary }
  const button = (label: string, action: () => Promise<unknown>, disabled = false, primary = false, pendingLabel = label, reportStatus = true) => (
    <Pressable disabled={disabled || busy} onPress={() => { void perform(action, pendingLabel, reportStatus) }}
      accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy: !!operationLabel && operationLabel === pendingLabel }}
      style={({ pressed }) => ({ minHeight: 48, padding: Pad.md, justifyContent: "center", borderRadius: Radius.lg,
        backgroundColor: primary ? Palette.cyan : Palette.surfaceLight, opacity: disabled || busy ? 0.5 : pressed ? 0.75 : 1 })}>
      <Text style={{ fontFamily: Fonts.semiBold, textAlign: "center", color: primary ? Palette.onAccent : Palette.text }}>{label}</Text>
    </Pressable>
  )
  const managementStore = state?.store ?? store
  const manage = () => Linking.openURL(managementStore === "APPLE" ? "https://apps.apple.com/account/subscriptions" : "https://play.google.com/store/account/subscriptions")
  const selectedLeague = state?.management?.leagues.find((league) => league.id === state.management?.selectedLeagueId)
  const paidUntil = state?.management?.paidUntil
  const date = paidUntil && Number.isFinite(Date.parse(paidUntil)) ? new Date(paidUntil).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }) : null
  const loading = organizer && !!userId && subscription.isPending
  return (
    <View style={{ gap: Gap.base }}>
      <View style={card}>
        <Text style={{ ...body, fontFamily: Fonts.semiBold }}>TU PLAN ACTUAL</Text>
        {loading ? <View style={{ flexDirection: "row", gap: Gap.sm, alignItems: "center" }}>
          <ActivityIndicator color={Palette.cyan} />
          <Text style={body}>Consultando tu suscripción…</Text>
        </View> : !organizer ? <>
          <Text style={{ fontFamily: Fonts.bold, fontSize: 22, color: Palette.text }}>Planes para organizar ligas</Text>
          <Text style={body}>{userId ? "Los planes están disponibles para cuentas organizadoras. Puedes activar ese perfil desde Cuenta." : "Inicia sesión con tu cuenta organizadora para consultar y administrar tu plan."}</Text>
        </> : !state && subscription.isError ? <>
          <Text selectable style={body}>No pudimos consultar tu suscripción. Reintenta para ver tu plan actual.</Text>
          {button("Reintentar", subscription.refetch, false, false, "Consultando tu suscripción…", false)}
        </> : <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Gap.sm }}>
            <Text style={{ fontFamily: Fonts.display, fontSize: 26, color: Palette.text }}>{active ? "Plan 1" : state?.verificationBlocked || state?.activeAttempt ? "Por verificar" : "Gratis"}</Text>
            {active && <Text style={{ color: Palette.success, backgroundColor: Palette.success10, paddingHorizontal: Pad.md, paddingVertical: Pad.micro, borderRadius: Radius.full, fontFamily: Fonts.semiBold }}>Activo</Text>}
          </View>
          <Text style={body}>{active ? "1 liga · Divisiones ilimitadas · Sin anuncios" : "1 liga · Hasta 3 divisiones · Con anuncios"}</Text>
          {!!selectedLeague && <Text selectable style={{ ...body, color: Palette.text }}>Liga incluida: {selectedLeague.nombre}</Text>}
          {active && date && <Text selectable style={body}>{state?.willRenew === false ? "Disponible hasta el" : "Periodo vigente hasta el"} {date}.</Text>}
          {active && state?.willRenew === false && <Text style={body}>Renovación desactivada. Conservas tus beneficios hasta que termine el periodo pagado.</Text>}
          {subscription.isError && !!state && <Text selectable style={{ ...body, color: Palette.warning }}>No pudimos actualizar el estado. Desliza hacia abajo para reintentar.</Text>}
          {(active || state?.store) && managementStore && button("Administrar suscripción", manage, false, active, "Abriendo tienda…", false)}
        </>}
        {!!operationLabel && <Text accessibilityLiveRegion="polite" style={{ ...body, color: Palette.cyan }}>{operationLabel}</Text>}
        {subscription.busy && !operationLabel && <Text accessibilityLiveRegion="polite" style={body}>Recuperando el estado de tu compra…</Text>}
        {(!!state?.activeAttempt || state?.verificationBlocked) && <View style={{ padding: Pad.base, gap: Gap.sm, borderRadius: Radius.lg, backgroundColor: Palette.warning10 }}>
          <Text style={{ ...body, color: Palette.text, fontFamily: Fonts.semiBold }}>{state.activeAttempt ? "Tu compra está en verificación" : "No pudimos verificar tu plan"}</Text>
          <Text style={body}>Actualiza el estado de la compra para confirmar tus beneficios.</Text>
          {button("Verificar compra", subscription.sync, !state.enabled || !state.billingAccountId, true, "Verificando compra…")}
        </View>}
      </View>

      <View style={{ ...card, borderColor: active ? Palette.border : Palette.cyan }}>
        <Text style={{ fontFamily: Fonts.display, fontSize: 21, color: Palette.text }}>{active ? "Lo que incluye tu plan" : "Más espacio para tu liga"}</Text>
        <Text style={body}>Con Plan 1, organiza todas tus divisiones en una sola liga y disfruta de la app sin anuncios.</Text>
        <View style={{ borderRadius: Radius.lg, backgroundColor: Palette.surfaceLight, padding: Pad.base, gap: Gap.md }}>
          <View style={{ flexDirection: "row", gap: Gap.sm }}>
            <Text style={{ ...body, flex: 1 }}>Incluye</Text>
            <Text style={{ ...body, flex: 1, textAlign: "center", fontFamily: Fonts.semiBold }}>Gratis</Text>
            <Text style={{ ...body, flex: 1, textAlign: "center", color: Palette.cyan, fontFamily: Fonts.bold }}>Plan 1</Text>
          </View>
          {[["Ligas", "1", "1"], ["Divisiones", "Hasta 3", "Ilimitadas"], ["Anuncios", "Con anuncios", "Sin anuncios"]].map(([label, free, paid]) => (
            <View key={label} style={{ flexDirection: "row", gap: Gap.sm }}>
              <Text style={{ ...body, flex: 1 }}>{label}</Text>
              <Text style={{ ...body, flex: 1, textAlign: "center" }}>{free}</Text>
              <Text style={{ ...body, flex: 1, textAlign: "center", color: Palette.text, fontFamily: Fonts.semiBold }}>{paid}</Text>
            </View>
          ))}
        </View>
        <Text style={body}>Tu liga incluida también se muestra sin anuncios a todos sus visitantes.</Text>
        {!active && organizer && !loading && !!state && <>
          {!!prices.data && <View style={{ gap: Gap.micro }}>
            <Text selectable style={{ fontFamily: Fonts.display, fontSize: 26, color: Palette.text }}>{prices.data.price} <Text style={{ fontFamily: Fonts.sans, fontSize: 14 }}>/ mes</Text></Text>
            <Text style={body}>Precio de tu tienda en {prices.data.currency}.</Text>
          </View>}
          {!store ? <Text style={body}>Para suscribirte, abre Tenka en iOS o Android.</Text>
            : !state.purchasesEnabled ? <View style={{ gap: Gap.micro }}>
              <Text style={{ ...body, color: Palette.cyan, fontFamily: Fonts.semiBold }}>Próximamente disponible</Text>
              <Text style={body}>Estamos preparando la suscripción en la tienda. Puedes seguir usando el plan gratuito.</Text>
            </View> : <>
              {prices.isLoading && <Text style={body}>Consultando precio en la tienda…</Text>}
              {priceUnavailable && <>
                <Text selectable style={body}>No pudimos obtener el precio. Puedes reintentar o compartir el diagnóstico.</Text>
                {button("Reintentar precio", async () => { await subscription.refetch(); await prices.refetch() }, prices.isFetching, false, "Consultando precio…", false)}
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: diagnosticOpen }} onPress={() => setDiagnosticOpen(!diagnosticOpen)} style={{ minHeight: 48, justifyContent: "center" }}>
                  <Text style={{ ...body, color: Palette.cyan }}>{diagnosticOpen ? "Ocultar diagnóstico" : "Ver diagnóstico del precio"}</Text>
                </Pressable>
                {diagnosticOpen && <>
                  <Text selectable style={{ ...body, fontSize: 12 }}>{diagnostic}</Text>
                  {button("Compartir diagnóstico", () => Share.share({ message: diagnostic }), false, false, "Abriendo opciones para compartir…", false)}
                </>}
              </>}
              {button("Suscribirme a Plan 1", subscription.purchase, !canPurchase, true, "Abriendo tienda…")}
              <Text style={{ ...body, fontSize: 12, lineHeight: 19 }}>Suscripción mensual con renovación automática. Confirma el precio y el pago en tu tienda. Puedes cancelar la renovación desde allí.</Text>
            </>}
        </>}
      </View>

      {!!state?.management && !!userId && <LeaguePlanSelection key={`${state.management.selectionVersion}:${state.management.code}:${state.management.selectedLeagueId}`} userId={userId} plan={state.management} />}

      <View style={card}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: helpOpen }} onPress={() => setHelpOpen(!helpOpen)} style={{ minHeight: 48, justifyContent: "center" }}>
          <Text style={{ fontFamily: Fonts.semiBold, fontSize: 16, color: Palette.text }}>{helpOpen ? "−" : "+"} Ayuda y compras</Text>
        </Pressable>
        {helpOpen && <>
          <Text style={{ ...body, color: Palette.text, fontFamily: Fonts.semiBold }}>¿Ya habías pagado?</Text>
          <Text style={body}>Restaura tu compra si cambiaste de teléfono o reinstalaste la app. Usa la misma cuenta de Apple o Google con la que te suscribiste.</Text>
          {organizer && button("Restaurar compras", subscription.restore, !canRestore, false, "Restaurando compras…")}
          {organizer && !state?.activeAttempt && !state?.verificationBlocked && <>
            <Text style={body}>Si el estado no coincide con tu compra, solicita una nueva verificación.</Text>
            {button("Verificar compra", subscription.sync, !state?.enabled || !state.billingAccountId, false, "Verificando compra…")}
          </>}
          <Text style={{ ...body, color: Palette.text, fontFamily: Fonts.semiBold }}>¿Qué pasa si vence mi plan?</Text>
          <Text style={body}>Vuelves a Gratis, con anuncios y hasta 3 divisiones administrables de la liga elegida. Las demás conservan sus datos y su visibilidad pública en modo lectura.</Text>
          <Text style={body}>Tus equipos propios no tienen límite comercial.</Text>
        </>}
      </View>
    </View>
  )
}
