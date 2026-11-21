import { Text, View } from "react-native"
import { Fonts, Gap, usePalette } from "@/constants/theme"
import type { BillingChangeOperationStatus, BillingChangeTiming, BillingChangeVariant } from "@/features/billing/types"
import { billingIntervalLabel, billingScheduledAtLabel } from "@/features/billing/utils/billing-display"

export default function BillingChangeSummary({ target, status, timing, price, scheduledAt, verifying }: {
  target: BillingChangeVariant | null
  status: BillingChangeOperationStatus | null
  timing: BillingChangeTiming | null
  price?: string
  scheduledAt?: string | null
  verifying: boolean
}) {
  const Palette = usePalette()
  const date = billingScheduledAtLabel(scheduledAt)
  const scheduled = status === "SCHEDULED"
  const ready = status === "SECOND_STEP_PENDING" && !verifying
  const title = scheduled ? "Cambio programado"
    : ready ? `Ya tienes ${target?.capacity ?? "más"} divisiones`
    : status ? "Estamos confirmando tu cambio"
    : target ? `${target.capacity} divisiones · ${billingIntervalLabel(target.billingInterval)}` : "Cambiar de plan"
  const message = scheduled
    ? `Tu plan de ${target?.capacity ?? "las divisiones elegidas"} divisiones comenzará ${date ? `el ${date}` : "en tu próxima renovación"}. Pago ${target ? billingIntervalLabel(target.billingInterval).toLowerCase() : "según lo elegido"}. No necesitas hacer nada más.`
    : ready
      ? "Conservas el aumento con tu periodicidad actual. Por ahora solo están disponibles los cambios de capacidad entre planes mensuales."
      : status
        ? "Te avisaremos aquí cuando esté confirmado. No necesitas repetir la compra."
        : timing === "TWO_STEP"
          ? "El aumento de divisiones se aplica al confirmarlo. La nueva periodicidad comienza en tu próxima renovación. Google Play te pedirá dos confirmaciones."
          : timing === "IMMEDIATE"
            ? "La nueva capacidad estará disponible cuando se verifique el cambio. Google Play calculará el ajuste por el tiempo restante."
            : "La nueva capacidad comenzará en tu próxima renovación. Hasta entonces conservas tu plan actual."
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: Gap.sm }}>
      <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 16 }}>{title}</Text>
      <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 14, lineHeight: 21 }}>{message}</Text>
      {price ? <Text style={{ color: Palette.cyan, fontFamily: Fonts.semiBold, fontSize: 14 }}>{price} · Pago {target ? billingIntervalLabel(target.billingInterval).toLowerCase() : "por periodo"}</Text> : null}
    </View>
  )
}
