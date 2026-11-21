/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { usePalette } from '@/constants/theme';

export function useTheme() {
  const palette = usePalette();
  return { text: palette.text, background: palette.black, backgroundElement: palette.surface, backgroundSelected: palette.surfaceLight, textSecondary: palette.textSecondary };
}
