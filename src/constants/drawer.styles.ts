import { StyleSheet } from "react-native"
import { Fonts, Pad, Gap, Radius, type ThemePalette } from "@/constants/theme"

export const createDrawerStyles = (Palette: ThemePalette) => StyleSheet.create({
  scroll: {
    backgroundColor: Palette.black,
  },
  content: {
    flexGrow: 1,
  },
  header: {
    paddingHorizontal: Pad.xl,
    paddingTop: Pad.base,
    paddingBottom: Pad.lg,
  },
  brand: {
    color: Palette.cyan,
    fontSize: 24,
    fontFamily: Fonts.brand,
    letterSpacing: 0.8,
  },
  brandDivider: {
    width: 32,
    height: 2,
    backgroundColor: Palette.cyan,
    marginVertical: Gap.sm,
  },
  brandSub: {
    color: Palette.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  navSection: {
    width: "100%",
    maxWidth: 224,
    alignSelf: "center",
    paddingHorizontal: Pad.sm,
    gap: Gap.micro,
  },
  itemContainer: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: Gap.sm,
    minHeight: 44,
    paddingVertical: Pad.sm,
    paddingHorizontal: Pad.md,
    borderRadius: Radius.md,
    borderLeftWidth: 3,
    borderLeftColor: "transparent",
  },
  itemContainerFocused: {
    backgroundColor: Palette.cyan10,
    borderLeftColor: Palette.cyan,
  },
  divider: {
    height: 1,
    backgroundColor: Palette.border,
    marginHorizontal: Pad.xl,
    marginVertical: Pad.base,
  },
  signInContainer: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 208,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: Gap.sm,
    paddingVertical: Pad.sm,
    paddingHorizontal: Pad.md,
    borderRadius: Radius.md,
  },
  signedOutAction: {
    backgroundColor: Palette.cyan10,
    borderWidth: 1,
    borderColor: Palette.borderActive,
  },
  footer: {
    marginTop: "auto",
    paddingTop: Pad.base,
    paddingBottom: Pad.md,
    borderTopWidth: 1,
    borderTopColor: Palette.border,
    marginHorizontal: Pad.xl,
    gap: Gap.md,
  },
  footerSpacing: {
    height: Gap.lg,
  },
  footerBrandRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: Gap.sm,
  },
  footerLogo: {
    width: 16,
    height: 16,
  },
  footerVersion: {
    color: Palette.textMuted,
    fontSize: 10,
    letterSpacing: 1,
  },
})
