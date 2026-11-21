import { useColorScheme } from "react-native"
import { useThemeStore } from "@/stores/themeStore"
import { DarkPalette, LightPalette, resolveTheme, type ThemePalette } from "@/constants/palettes"

export function useAppTheme(): "light" | "dark" {
  const preference = useThemeStore((state) => state.theme)
  return resolveTheme(preference, useColorScheme())
}

export function usePalette(): ThemePalette {
  return useAppTheme() === "light" ? LightPalette : DarkPalette
}
