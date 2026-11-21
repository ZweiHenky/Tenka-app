import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Fonts, Gap, Pad, usePalette, Radius } from "@/constants/theme"

export default function BillingHelp() {
  const Palette = usePalette()
  const [open, setOpen] = useState(false)
  return <View style={{ borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.border, paddingHorizontal: Pad.base }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
      <MaterialIcons name="help-outline" size={20} color={Palette.textMuted} />
      <Text style={{ flex: 1, color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 14 }}>Cómo funcionan los planes</Text>
      <MaterialIcons name={open ? "expand-less" : "expand-more"} size={22} color={Palette.textMuted} />
    </Pressable>
    {open ? <View style={{ gap: Gap.md, paddingBottom: Pad.base }}>
      {[
        ["Capacidad compartida", "Tu plan cubre el total de divisiones entre todas tus ligas. Un plan de 3 permite hasta 3 ligas y 3 divisiones en total."],
        ["Aumentar o reducir", "Los aumentos se aplican cuando se verifica el cambio. Las reducciones comienzan en la siguiente renovación."],
        ["Espacios del periodo", "Se paga el plan completo. Finalizar o eliminar una división no libera su espacio durante el periodo actual."],
        ["Cancelación", "Gestiona la renovación en tu tienda. Si se termina tu acceso pagado, tus datos se conservan; las divisiones fuera del plan gratuito quedan en modo lectura."],
      ].map(([title, text]) => <View key={title} style={{ gap: Gap.micro }}>
        <Text style={{ color: Palette.text, fontFamily: Fonts.medium, fontSize: 13 }}>{title}</Text>
        <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20 }}>{text}</Text>
      </View>)}
    </View> : null}
  </View>
}
