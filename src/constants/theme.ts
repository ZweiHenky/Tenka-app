/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';
import { DarkPalette, LightPalette } from './palettes';
export type { ThemePalette } from './palettes';
export { usePalette, useAppTheme } from '@/shared/hooks/usePalette';

export const Colors = {
  light: {
    text: LightPalette.text,
    background: LightPalette.black,
    backgroundElement: LightPalette.surface,
    backgroundSelected: LightPalette.surfaceLight,
    textSecondary: LightPalette.textSecondary,
  },
  dark: {
    text: DarkPalette.text,
    background: DarkPalette.black,
    backgroundElement: DarkPalette.surface,
    backgroundSelected: DarkPalette.surfaceLight,
    textSecondary: DarkPalette.textSecondary,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Font family tokens — loaded via expo-font in _layout.tsx */
export const Fonts = {
  /** Inter Regular — body text */
  sans: "Inter_400Regular",
  /** Inter Medium — buttons, labels */
  medium: "Inter_500Medium",
  /** Inter SemiBold — table data, stats */
  semiBold: "Inter_600SemiBold",
  /** Inter Bold — strong emphasis */
  bold: "Inter_700Bold",
  /** Space Grotesk SemiBold — brand titles (Tenka) */
  brand: "SpaceGrotesk_600SemiBold",
  /** Sora SemiBold — league names, section headers */
  display: "Sora_600SemiBold",
  /** Sora Bold — scores, numerals */
  displayBold: "Sora_700Bold",
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/** Border radius tokens — always use these, never raw values */
export const Radius = {
  none: 0,
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 24,
  full: 999,
} as const;

/** Padding tokens (internal spacing) */
export const Pad = {
  micro: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

/** Margin / gap tokens (external spacing) */
export const Gap = {
  micro: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 24,
  xl: 32,
} as const;

/** Static dark palette for non-React helpers. UI must use usePalette(). */
export const Palette = DarkPalette;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
