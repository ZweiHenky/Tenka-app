import { Fonts, Gap, Pad, Radius, type ThemePalette } from "./theme"

/** Shared form metrics: screens compose fields rather than redefining them. */
export const FormTokens = {
  inputHeight: 54,
  multilineHeight: 112,
  avatarSize: 112,
  inputRadius: Radius.lg,
  sectionRadius: Radius.xl,
  sectionPadding: Pad.lg,
  sectionGap: Gap.lg,
}

export const FormType = {
  heading: { fontFamily: Fonts.display, fontSize: 18 },
  label: { fontFamily: Fonts.semiBold, fontSize: 13 },
  input: { fontFamily: Fonts.medium, fontSize: 15 },
  body: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20 },
  caption: { fontFamily: Fonts.medium, fontSize: 12, lineHeight: 18 },
}

export function formControlStyle(palette: ThemePalette, state: { error?: boolean; active?: boolean; disabled?: boolean } = {}) {
  return {
    minHeight: FormTokens.inputHeight,
    borderRadius: FormTokens.inputRadius,
    borderCurve: "continuous" as const,
    borderWidth: 1,
    borderColor: state.error ? palette.danger : state.active ? palette.cyan : palette.border,
    backgroundColor: state.active ? palette.cyan10 : palette.surfaceLight,
    paddingHorizontal: Pad.base,
    opacity: state.disabled ? 0.6 : 1,
  }
}
