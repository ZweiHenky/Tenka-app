import { StyleSheet } from "react-native"
import { Gap, Radius, type ThemePalette } from "@/constants/theme"

export const createSignInStyles = (Palette: ThemePalette) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Palette.black,
    justifyContent: "space-between",
    paddingHorizontal: 40,
    paddingVertical: 80,
  },
  header: {
    alignItems: "flex-start",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Gap.base,
  },
  brandDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Palette.cyan,
  },
  logoHorizontal: {
    width: "120%",
    height: 250,
    alignSelf: "center",
  },
  brandDividerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 32,
    marginBottom: 24,
    gap: 8,
  },
  divider: {
    width: 48,
    height: 1,
    backgroundColor: Palette.cyan,
  },
  description: {
    color: Palette.textSecondary,
    fontSize: 14,
    lineHeight: 24,
    maxWidth: 280,
  },
  buttons: {
    alignItems: "center",
    gap: Gap.base,
  },
  signInLabel: {
    color: Palette.cyan,
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
  },
  providerRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Gap.base,
  },
  providerButton: {
    flex: 1,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.xl,
  },
  moreButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    marginTop: 4,
  },
  moreButtonText: {
    color: Palette.textMuted,
    fontSize: 13,
    fontWeight: "500",
  },
  footer: {
    alignItems: "flex-start",
  },
  footerDivider: {
    width: 32,
    height: 1,
    backgroundColor: Palette.cyan,
    opacity: 0.5,
    marginBottom: 12,
  },
  footerText: {
    color: Palette.textMuted,
    fontSize: 10,
    letterSpacing: 2.4,
    textTransform: "uppercase",
  },
})
