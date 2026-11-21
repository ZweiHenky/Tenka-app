import { Pressable, Text, View } from "react-native"
import { Fonts, Gap, Pad, usePalette, Radius } from "@/constants/theme"

interface Props {
  capacities: number[]
  selected: number | null
  current?: number
  disabled?: boolean
  onSelect: (capacity: number) => void
}

export default function BillingCapacitySelector({ capacities, selected, current, disabled, onSelect }: Props) {
  const Palette = usePalette()
  return (
    <View accessibilityLabel="Número de divisiones del plan" style={{ gap: Gap.sm }}>
      <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 13 }}>¿Cuántas divisiones necesitas?</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Gap.sm }}>
        {capacities.map((capacity) => {
          const active = selected === capacity
          const isCurrent = current === capacity
          return (
            <Pressable key={capacity} accessibilityRole="radio" accessibilityLabel={`${capacity} divisiones${isCurrent ? ", plan actual" : ""}`}
              accessibilityState={{ checked: active, disabled }} disabled={disabled} onPress={() => onSelect(capacity)}
              style={{ minWidth: 56, minHeight: 56, paddingHorizontal: Pad.sm, alignItems: "center", justifyContent: "center", gap: 2, borderRadius: Radius.md,
                borderWidth: 1, borderColor: active ? Palette.cyan : Palette.border, backgroundColor: active ? Palette.cyan10 : Palette.surfaceLight, opacity: disabled ? 0.5 : 1 }}>
              <Text style={{ color: active ? Palette.cyan : Palette.text, fontFamily: Fonts.displayBold, fontSize: 18 }}>{capacity}</Text>
              {isCurrent ? <Text style={{ color: active ? Palette.cyan : Palette.textMuted, fontFamily: Fonts.medium, fontSize: 10 }}>Actual</Text> : null}
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
