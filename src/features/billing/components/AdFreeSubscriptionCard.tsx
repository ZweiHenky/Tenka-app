import { useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ActivityIndicator, Linking, Platform, Pressable, Text, View } from "react-native"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"
import { revenueCatClient } from "@/infrastructure/billing/revenueCatNative"
import { resolveBillingPackage } from "@/infrastructure/billing/revenueCatPackage"
import type { AdFreeOperationResult } from "../hooks/useAdFree"
import { useSubscription } from "../SubscriptionProvider"
import { NativePresentationBusyError } from "@/shared/utils/native-presentation"
import { useAdCoverage } from "../hooks/useAdCoverage"
import { useToast } from "@/shared/components/Toast"
import LeaguePlanSelection from "./LeaguePlanSelection"
import { adFreeVerificationMessage } from "../ad-free"
import { ADS_ENABLED } from "@/features/ads/config"

export default function AdFreeSubscriptionCard({ userId, organizer }: { userId?: string; organizer: boolean }) {
  const Palette = usePalette()
  const toast = useToast()
  const subscription = useSubscription()
  const state = subscription.data
  const [helpOpen, setHelpOpen] = useState(false)
  const [operationLabel, setOperationLabel] = useState<string | null>(null)
  const store = Platform.OS === "ios" ? "APPLE" : Platform.OS === "android" ? "GOOGLE" : null
  const ios = store === "APPLE"
  const showAdsBenefit = ADS_ENABLED
  const pending = !!(subscription.pending || state?.activeAttempt || state?.verificationBlocked)
  const selection = store ? state?.catalog?.products[store] : undefined
  const prices = useQuery({
    queryKey: ["billing", "ad-free-price", userId, state?.billingAccountId, state?.catalog?.version, store],
    enabled: organizer && !pending && !!state?.enabled && !!state.billingAccountId && !!selection,
    queryFn: async () => {
      const id = state?.billingAccountId
      if (!id || !selection || (await revenueCatClient.attach(id)).status !== "READY") throw new Error("Tienda no disponible")
      const { product } = resolveBillingPackage(await revenueCatClient.getOfferings(id), selection)
      return { price: product.priceString, currency: product.currencyCode }
    },
    staleTime: 5 * 60_000,
  })
  const active = useAdCoverage({ adsSuppressed: state?.management?.code === "PLAN_1", validUntil: state?.management?.paidUntil ?? null })
  const priceUnavailable = prices.isError || !selection || !state?.enabled || !state?.billingAccountId
  const previous = useRef({ userId, active, known: !!state })
  useEffect(() => {
    const last = previous.current
    if (last.userId === userId && last.known && !last.active && active) toast.success("¡Plan 1 activado!")
    previous.current = { userId, active, known: !!state }
  }, [userId, active, state, toast])
  const canPurchase = state?.catalog?.planCode === "PLAN_1" && !!state.purchasesEnabled && !!prices.data && !priceUnavailable && !!store && !state.activeAttempt && !active && !state.verificationBlocked && !subscription.isError
  const canRestore = !!state?.enabled && !!store && !pending
  const perform = async (action: () => Promise<unknown>, label: string, reportStatus: boolean) => {
    setOperationLabel(label)
    try {
      const result = await action() as AdFreeOperationResult | undefined
      if (!reportStatus) return
      if (result?.outcome === "CANCELED") toast.info("Compra cancelada.")
      else if (result?.outcome === "NOT_OPENED") toast.error("No se pudo abrir la tienda. Inténtalo más tarde.")
      else if (result?.emptyRestore) toast.info("No encontramos una suscripción activa en esta cuenta.")
      else if (result?.outcome === "PENDING") toast.info("La tienda tiene el pago pendiente de aprobación.")
    } catch (error) {
      if (error instanceof NativePresentationBusyError) { toast.info(error.message); return }
      toast.error("No pudimos completar la operación. Inténtalo de nuevo más tarde.")
    } finally { setOperationLabel(null) }
  }
  const busy = subscription.busy || !!operationLabel
  const card = { padding: Pad.lg, gap: Gap.md, borderRadius: Radius.xl, backgroundColor: Palette.surface, borderWidth: 1, borderColor: Palette.border }
  const body = { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 22, color: Palette.textSecondary }
  const button = (label: string, action: () => Promise<unknown>, disabled = false, primary = false, pendingLabel = label, reportStatus = true) => (
    <Pressable disabled={disabled || busy} onPress={() => { void perform(action, pendingLabel, reportStatus) }}
      accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy: !!operationLabel && operationLabel === pendingLabel }}
      style={{ minHeight: 48, padding: Pad.md, justifyContent: "center", borderRadius: Radius.lg,
        borderWidth: 1, borderColor: primary ? Palette.cyan : Palette.border,
        backgroundColor: primary ? disabled || busy ? Palette.cyan20 : Palette.cyan : Palette.surfaceLight }}>
      <Text style={{ fontFamily: Fonts.semiBold, textAlign: "center", color: disabled || busy ? Palette.textSecondary : primary ? Palette.onAccent : Palette.text }}>{label}</Text>
    </Pressable>
  )
  const managementStore = state?.store ?? store
  const legalLink = (label: string, url: string) => (
    <Pressable accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}
      onPress={() => { void Linking.openURL(url).catch(() => toast.error("No se pudo abrir el enlace.")) }}>
      <Text style={{ ...body, color: Palette.cyan, textDecorationLine: "underline" }}>{label}</Text>
    </Pressable>
  )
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
            <Text style={{ fontFamily: Fonts.display, fontSize: 26, color: Palette.text }}>{active ? "Plan 1" : pending ? "En proceso" : "Gratis"}</Text>
            {active && <Text style={{ color: Palette.success, backgroundColor: Palette.success10, paddingHorizontal: Pad.md, paddingVertical: Pad.micro, borderRadius: Radius.full, fontFamily: Fonts.semiBold }}>Activo</Text>}
          </View>
          <Text style={body}>{active ? "1 liga · Divisiones ilimitadas" : "1 liga · Hasta 3 divisiones"}{showAdsBenefit && (active ? " · Sin anuncios" : " · Con anuncios")}</Text>
          {!!selectedLeague && <Text selectable style={{ ...body, color: Palette.text }}>Liga incluida: {selectedLeague.nombre}</Text>}
          {active && date && <Text selectable style={body}>{state?.willRenew === false ? "Disponible hasta el" : "Periodo vigente hasta el"} {date}.</Text>}
          {active && state?.willRenew === false && <Text style={body}>Renovación desactivada. Conservas tus beneficios hasta que termine el periodo pagado.</Text>}
          {subscription.isError && !!state && <Text selectable style={{ ...body, color: Palette.warning }}>No pudimos actualizar el estado. Desliza hacia abajo para reintentar.</Text>}
          {(active || state?.store) && managementStore && button("Administrar suscripción", manage, false, active, "Abriendo tienda…", false)}
        </>}
        {!!operationLabel && <Text accessibilityLiveRegion="polite" style={{ ...body, color: Palette.cyan }}>{operationLabel}</Text>}
        {subscription.busy && !operationLabel && <Text accessibilityLiveRegion="polite" style={body}>Recuperando el estado de tu compra…</Text>}
        {pending && <View style={{ padding: Pad.base, gap: Gap.sm, borderRadius: Radius.lg, backgroundColor: Palette.warning10 }}>
          <Text accessibilityLiveRegion="polite" style={{ ...body, color: Palette.text, fontFamily: Fonts.semiBold }}>{subscription.delayed ? "La confirmación está tardando más de lo habitual" : "Estamos confirmando tu suscripción"}</Text>
          <Text selectable style={body}>{adFreeVerificationMessage(state?.verificationBlockedReason)}</Text>
          {(subscription.delayed || state?.verificationBlocked) && legalLink("Contactar a soporte", "mailto:support@tenka.studio")}
        </View>}
      </View>

      <View style={{ ...card, borderColor: active ? Palette.border : Palette.cyan }}>
        <Text style={{ fontFamily: Fonts.display, fontSize: 21, color: Palette.text }}>{active ? "Lo que incluye tu plan" : "Más espacio para tu liga"}</Text>
        <Text style={body}>{showAdsBenefit ? "Con Plan 1, organiza todas tus divisiones en una sola liga y disfruta de la app sin anuncios." : "Plan 1 es una suscripción mensual que te permite administrar una liga con divisiones ilimitadas."}</Text>
        <View style={{ borderRadius: Radius.lg, backgroundColor: Palette.surfaceLight, padding: Pad.base, gap: Gap.md }}>
          <View style={{ flexDirection: "row", gap: Gap.sm }}>
            <Text style={{ ...body, flex: 1 }}>Incluye</Text>
            <Text style={{ ...body, flex: 1, textAlign: "center", fontFamily: Fonts.semiBold }}>Gratis</Text>
            <Text style={{ ...body, flex: 1, textAlign: "center", color: Palette.cyan, fontFamily: Fonts.bold }}>Plan 1</Text>
          </View>
          {[["Ligas", "1", "1"], ["Divisiones", "Hasta 3", "Ilimitadas"], ...(showAdsBenefit ? [["Anuncios", "Con anuncios", "Sin anuncios"]] : [])].map(([label, free, paid]) => (
            <View key={label} style={{ flexDirection: "row", gap: Gap.sm }}>
              <Text style={{ ...body, flex: 1 }}>{label}</Text>
              <Text style={{ ...body, flex: 1, textAlign: "center" }}>{free}</Text>
              <Text style={{ ...body, flex: 1, textAlign: "center", color: Palette.text, fontFamily: Fonts.semiBold }}>{paid}</Text>
            </View>
          ))}
        </View>
        {showAdsBenefit && <Text style={body}>Tu liga incluida también se muestra sin anuncios a todos sus visitantes.</Text>}
        {!active && !pending && organizer && !loading && !!state && <>
          {!!prices.data && !priceUnavailable && <View style={{ gap: Gap.micro }}>
            <Text selectable style={{ fontFamily: Fonts.display, fontSize: 26, color: Palette.text }}>{prices.data.price} <Text style={{ fontFamily: Fonts.sans, fontSize: 14 }}>/ mes</Text></Text>
            <Text style={body}>Precio de tu tienda en {prices.data.currency}.</Text>
          </View>}
          {!store ? <Text style={body}>Para suscribirte, abre Tenka en iOS o Android.</Text>
            : !state.purchasesEnabled && ios ? <Text style={body}>Las compras están pausadas. Puedes seguir usando tu cuenta y restaurar compras anteriores.</Text>
            : !state.purchasesEnabled ? <View style={{ gap: Gap.micro }}>
              <Text style={{ ...body, color: Palette.cyan, fontFamily: Fonts.semiBold }}>Próximamente disponible</Text>
              <Text style={body}>Estamos preparando la suscripción en la tienda. Puedes seguir usando el plan gratuito.</Text>
            </View> : <>
              {prices.isLoading && <Text style={body}>Consultando precio en la tienda…</Text>}
              {priceUnavailable && <>
                <Text selectable style={body}>No pudimos consultar el precio en la tienda. Inténtalo de nuevo.</Text>
                {button("Reintentar precio", async () => { await subscription.refetch(); if (selection && state.enabled && state.billingAccountId) await prices.refetch() }, prices.isFetching, false, "Consultando precio…", false)}
              </>}
              {ios && <Text style={body}>Apple cobrará el pago a tu cuenta al confirmar la compra. La suscripción se renueva automáticamente cada mes, salvo que la canceles al menos 24 horas antes de que termine el periodo actual. Puedes cancelarla en Ajustes → tu nombre → Suscripciones.</Text>}
              {button("Suscribirme a Plan 1", subscription.purchase, !canPurchase, true, "Abriendo tienda…")}
              {!ios && <Text style={{ ...body, fontSize: 12, lineHeight: 19 }}>Suscripción mensual con renovación automática. Confirma el precio y el pago en tu tienda. Puedes cancelar la renovación desde allí.</Text>}
            </>}
        </>}
        {organizer && !!store && !pending && button("Restaurar compras", subscription.restore, !canRestore, false, "Restaurando compras…")}
        {ios && <>
          <View>
            {legalLink("Términos de uso (EULA)", "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")}
            {legalLink("Política de privacidad", "https://tenka.studio/aviso-de-privacidad")}
          </View>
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
          <Text style={{ ...body, color: Palette.text, fontFamily: Fonts.semiBold }}>¿Qué pasa si vence mi plan?</Text>
          <Text style={body}>Vuelves a Gratis y puedes administrar hasta 3 divisiones de la liga elegida. Las demás conservan sus datos y su visibilidad pública en modo lectura.</Text>
          <Text style={body}>Tus equipos propios no tienen límite comercial.</Text>
        </>}
      </View>
    </View>
  )
}
