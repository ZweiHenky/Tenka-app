import type { ReactNode } from "react"
import { Text, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Gap, usePalette } from "@/constants/theme"
import { FormTokens, FormType } from "@/constants/forms"

export default function FormSection({ title, hint, children, icon, accessory, variant = "card" }: { title: string; hint?: string; children: ReactNode; icon?: keyof typeof MaterialIcons.glyphMap; accessory?: ReactNode; variant?: "card" | "plain" }) {
  const Palette = usePalette()
  return (
    <View style={{ gap: FormTokens.sectionGap, ...(variant === "card" ? { padding: FormTokens.sectionPadding, borderRadius: FormTokens.sectionRadius, borderCurve: "continuous" as const, borderWidth: 1, borderColor: Palette.border, backgroundColor: Palette.surface } : {}) }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Gap.md, alignItems: "center" }}>
        {icon ? <View style={{ width: 36, height: 36, borderRadius: FormTokens.inputRadius, backgroundColor: Palette.cyan10, justifyContent: "center", alignItems: "center" }}><MaterialIcons name={icon} size={20} color={Palette.cyan} accessible={false} /></View> : null}
        <View style={{ flex: 1, gap: Gap.micro }}>
          <Text accessibilityRole="header" style={{ ...FormType.heading, color: Palette.text }}>{title}</Text>
          {hint ? <Text style={{ ...FormType.body, color: Palette.textSecondary }}>{hint}</Text> : null}
        </View>
        {accessory}
      </View>
      {children}
    </View>
  )
}
