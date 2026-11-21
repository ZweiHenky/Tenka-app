export const DarkPalette = {
  black: "#101010", dark: "#11151D", surface: "#171C26", surfaceLight: "#202736",
  white: "#FFFFFF", text: "#FFFFFF", textSecondary: "#B0BAC9", textMuted: "#7A8598",
  cyan: "#4DD0E1", cyanBright: "#7CE7F2", cyanDark: "#2196A8",
  success: "#69F0AE", danger: "#FF5252", warning: "#FFD54F",
  cyan10: "#4DD0E11A", cyan20: "#4DD0E133", success10: "#69F0AE1A", danger10: "#FF52521A", warning10: "#FFD54F1A",
  playoff: "#A78BFA", playoff10: "#A78BFA1A",
  overlay: "#090B10CC", dark40: "#090B1066", dark60: "#090B1099", border: "#293241", borderActive: "#4DD0E1",
  onAccent: "#090B10", onImage: "#FFFFFF", imageMuted: "#D8E0EA", imageBadge: "#11151DE6", cardBorder: "#4DD0E155",
} as const

export type ThemePalette = { [Key in keyof typeof DarkPalette]: string }

export const LightPalette: ThemePalette = {
  black: "#F3F6FA", dark: "#FFFFFF", surface: "#FFFFFF", surfaceLight: "#EAF0F6",
  white: "#FFFFFF", text: "#142333", textSecondary: "#526477", textMuted: "#64748B",
  cyan: "#087F8C", cyanBright: "#087F8C", cyanDark: "#066773",
  success: "#18734A", danger: "#C43737", warning: "#926000",
  cyan10: "#E3F4F5", cyan20: "#C9E9EB", success10: "#E7F5EC", danger10: "#FDECEC", warning10: "#FFF4D6",
  playoff: "#7050B5", playoff10: "#F0EBFA",
  overlay: "#14233399", dark40: "#14233366", dark60: "#14233399", border: "#D7E0EA", borderActive: "#087F8C",
  onAccent: "#FFFFFF", onImage: "#FFFFFF", imageMuted: "#D8E0EA", imageBadge: "#11151DE6", cardBorder: "#B3DADD",
}

export type ThemePreference = "light" | "dark" | "system"
export function resolveTheme(preference: ThemePreference, system: string | null | undefined): "light" | "dark" {
  return preference === "system" ? system === "light" ? "light" : "dark" : preference
}
