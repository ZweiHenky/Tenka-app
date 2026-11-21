import { useState } from "react"
import { ActivityIndicator, Pressable, Text, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Fonts, Gap, Pad, usePalette, Radius } from "@/constants/theme"
import { COMMERCE_CAPACITIES } from "../commerce-policy"
import type { BillingOfferingPeriod } from "../types"
import type { BillingDivisionOption } from "../hooks/useBillingDivisions"
import BillingCapacitySelector from "./BillingCapacitySelector"

type AvailablePeriod = Extract<BillingOfferingPeriod, { status: "AVAILABLE" }>
interface Props {
  capacity: number
  period?: BillingOfferingPeriod
  onCapacityChange: (capacity: number) => void
  divisions: BillingDivisionOption[]
  divisionsLoading: boolean
  divisionsError: boolean
  onRetryDivisions: () => void
  selectedDivisionIds: string[]
  fixedDivisionId?: string
  onToggleDivision: (id: string) => void
  selectionFits: boolean
  canPurchase: boolean
  busy: boolean
  onPurchase: (period: AvailablePeriod) => void
}

export default function BillingPurchasePlan(props: Props) {
  const Palette = usePalette()
  const [selectingDivisions, setSelectingDivisions] = useState(false)
  const available = props.period?.status === "AVAILABLE" ? props.period : null
  const selectedCount = props.selectedDivisionIds.length + (props.fixedDivisionId ? 1 : 0)
  const disabled = !available || !props.canPurchase || props.busy
    || (selectingDivisions && (!props.selectionFits || props.divisionsLoading || props.divisionsError))
  return (
    <View style={{ padding: Pad.lg, gap: Gap.base, borderWidth: 1, borderColor: Palette.border, backgroundColor: Palette.surface, borderRadius: Radius.xl }}>
      <View style={{ gap: Gap.micro }}>
        <Text accessibilityRole="header" style={{ color: Palette.text, fontFamily: Fonts.display, fontSize: 20 }}>{selectingDivisions ? "Elige tus divisiones" : "Elige tu plan mensual"}</Text>
        <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 13 }}>{selectingDivisions ? "Paso 2 de 2 · Antes de ir a la tienda" : "Paso 1 de 2 · Capacidad del plan"}</Text>
      </View>
      {!selectingDivisions ? <BillingCapacitySelector capacities={COMMERCE_CAPACITIES} selected={props.capacity} disabled={props.busy} onSelect={props.onCapacityChange} /> : null}
      <View accessibilityLiveRegion="polite" style={{ gap: Gap.sm, backgroundColor: Palette.cyan10, borderRadius: Radius.lg, padding: Pad.base }}>
        <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 16 }}>{props.capacity} divisiones · Hasta {props.capacity} ligas</Text>
        {available ? <>
          <Text style={{ color: Palette.cyan, fontFamily: Fonts.displayBold, fontSize: 27 }}>{available.priceString}<Text style={{ fontFamily: Fonts.sans, fontSize: 14 }}> / mes</Text></Text>
          <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>{available.currencyCode} · Renovación automática</Text>
        </> : <Text style={{ color: Palette.warning, fontFamily: Fonts.medium, fontSize: 13 }}>Este plan no está disponible en tu tienda.</Text>}
      </View>
      {selectingDivisions ? <View style={{ gap: Gap.sm }}>
        <Text style={{ color: props.selectionFits ? Palette.textSecondary : Palette.danger, fontFamily: Fonts.medium, fontSize: 13 }}>{selectedCount} de {props.capacity} divisiones seleccionadas</Text>
        <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18 }}>Puedes dejar espacios libres y crear divisiones después. Una división asignada conserva su espacio hasta terminar el periodo.</Text>
        {props.divisionsLoading ? <ActivityIndicator color={Palette.cyan} />
          : props.divisionsError ? <Pressable accessibilityRole="button" onPress={props.onRetryDivisions} style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={{ color: Palette.warning, fontFamily: Fonts.medium }}>No pudimos cargar tus divisiones. Reintentar</Text>
          </Pressable> : props.divisions.length === 0 ? <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13 }}>Aún no tienes divisiones para seleccionar.</Text>
            : props.divisions.map((division) => {
              const fixed = division.id === props.fixedDivisionId
              const selected = fixed || props.selectedDivisionIds.includes(division.id)
              return <Pressable key={division.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected, disabled: fixed || props.busy }}
                disabled={fixed || props.busy} onPress={() => props.onToggleDivision(division.id)}
                style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: Gap.md, padding: Pad.md, borderWidth: 1, borderColor: selected ? Palette.cyan : Palette.border, borderRadius: Radius.md }}>
                <MaterialIcons name={selected ? "check-box" : "check-box-outline-blank"} size={24} color={selected ? Palette.cyan : Palette.textMuted} />
                <View style={{ flex: 1, gap: Gap.micro }}>
                  <Text style={{ color: Palette.text, fontFamily: Fonts.medium, fontSize: 14 }}>{division.nombre}</Text>
                  <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>{division.ligaNombre}</Text>
                  {fixed ? <Text style={{ color: Palette.cyan, fontFamily: Fonts.sans, fontSize: 12 }}>Se incluye automáticamente</Text> : null}
                </View>
              </Pressable>
            })}
      </View> : null}
      {props.canPurchase ? <Pressable accessibilityRole="button" disabled={disabled}
        onPress={() => { if (available) { if (selectingDivisions) props.onPurchase(available); else setSelectingDivisions(true) } }}
        style={{ minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: Palette.cyan, opacity: disabled ? 0.5 : 1 }}>
        {props.busy ? <ActivityIndicator color={Palette.onAccent} /> : <Text style={{ color: Palette.onAccent, fontFamily: Fonts.semiBold, fontSize: 14 }}>{selectingDivisions ? "Revisar y continuar" : "Continuar"}</Text>}
      </Pressable> : null}
      {selectingDivisions ? <Pressable accessibilityRole="button" disabled={props.busy} onPress={() => setSelectingDivisions(false)} style={{ minHeight: 44, justifyContent: "center", alignItems: "center" }}>
        <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 13 }}>Volver a los planes</Text>
      </Pressable> : null}
    </View>
  )
}
