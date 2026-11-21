import { Pressable, Text, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"
import { useThemeStore } from "@/stores/themeStore"

const options = [
  { value: "light", label: "Claro", icon: "light-mode" },
  { value: "dark", label: "Oscuro", icon: "dark-mode" },
  { value: "system", label: "Sistema", icon: "brightness-auto" },
] as const

export default function ThemeSelector({ compact = false }: { compact?: boolean }) {
  const Palette = usePalette()
  const theme = useThemeStore((state) => state.theme)
  const setTheme = useThemeStore((state) => state.setTheme)
  const hydrated = useThemeStore((state) => state.hasHydrated)
  return <View style={{ gap: Gap.sm }}>
    <Text accessibilityRole="header" style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 14, textAlign: compact ? "center" : "left" }}>Apariencia</Text>
    <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: compact ? "wrap" : "nowrap", justifyContent: "center", gap: compact ? Gap.md : Gap.micro, alignSelf: compact ? "center" : "stretch" }}>
      {options.map(({ value, label, icon }) => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`Tema ${label.toLowerCase()}`}
        accessibilityState={{ checked: theme === value, disabled: !hydrated }} disabled={!hydrated} onPress={() => setTheme(value)}
        style={{ flex: compact ? undefined : 1, width: compact ? 44 : undefined, minHeight: compact ? 44 : 58, flexDirection: compact ? "row" : "column", alignItems: "center", justifyContent: "center", gap: Gap.micro, paddingVertical: Pad.sm, borderRadius: Radius.md,
          borderWidth: 1, borderColor: theme === value ? Palette.cyan : Palette.border, backgroundColor: theme === value ? Palette.cyan10 : Palette.surface }}>
        <MaterialIcons name={icon} size={20} color={theme === value ? Palette.cyan : Palette.textMuted} />
        {!compact ? <Text style={{ color: theme === value ? Palette.cyan : Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 12 }}>{label}</Text> : null}
      </Pressable>)}
    </View>
    {!compact && theme === "system" ? <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>Se adapta al tema de tu dispositivo.</Text> : null}
  </View>
}
