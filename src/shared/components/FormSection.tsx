import type { ReactNode } from "react"
import { Text, View } from "react-native"
import { Fonts, Gap, usePalette } from "@/constants/theme"

export default function FormSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const Palette = usePalette()
  return (
    <View style={{ gap: Gap.base }}>
      <View style={{ gap: Gap.micro }}>
        <Text accessibilityRole="header" style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 18 }}>{title}</Text>
        {hint ? <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13 }}>{hint}</Text> : null}
      </View>
      {children}
    </View>
  )
}
