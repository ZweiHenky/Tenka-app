import type { ReactNode } from "react"
import { Text, TouchableOpacity, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"

interface Props {
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  children: ReactNode
  description?: string
  summary?: string
}

export default function AdvancedFormOptions({ expanded, onExpandedChange, children, description, summary }: Props) {
  const Palette = usePalette()
  return (
    <View style={{ gap: Gap.lg }}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityHint={expanded ? "Oculta los campos opcionales" : "Muestra todos los campos opcionales"}
        onPress={() => onExpandedChange(!expanded)}
        style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm, padding: Pad.base, minHeight: 48, backgroundColor: Palette.surface, borderWidth: 1, borderColor: Palette.border, borderRadius: Radius.xl }}
      >
        <View style={{ flex: 1, gap: Gap.micro }}>
          <Text style={{ fontFamily: Fonts.semiBold, fontSize: 15, color: Palette.text }}>Opciones avanzadas</Text>
          {description ? <Text style={{ fontFamily: Fonts.sans, fontSize: 12, color: Palette.textSecondary }}>{description}</Text> : null}
          {summary ? <Text style={{ fontFamily: Fonts.medium, fontSize: 12, color: Palette.textSecondary }}>{summary}</Text> : null}
        </View>
        <MaterialIcons name={expanded ? "expand-less" : "expand-more"} size={24} color={Palette.textSecondary} />
      </TouchableOpacity>
      {expanded ? children : null}
    </View>
  )
}
