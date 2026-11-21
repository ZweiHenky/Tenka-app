import { describe, expect, it } from "vitest"
import { DarkPalette, LightPalette, resolveTheme } from "./palettes"

function luminance(hex: string) {
  const channels = [1, 3, 5].map((start) => {
    const s = parseInt(hex.slice(start, start + 2), 16) / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}
function contrast(a: string, b: string) {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

describe("theme palettes", () => {
  it.each([LightPalette, DarkPalette])("keeps body text and solid action labels readable", (palette) => {
    for (const surface of [palette.black, palette.surface, palette.surfaceLight]) {
      expect(contrast(palette.text, surface)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(palette.textSecondary, surface)).toBeGreaterThanOrEqual(4.5)
    }
    for (const background of [palette.cyan, palette.success, palette.danger, palette.warning, palette.playoff]) {
      expect(contrast(palette.onAccent, background)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it("preserves the same tokens and invariant white text over images", () => {
    expect(Object.keys(LightPalette).sort()).toEqual(Object.keys(DarkPalette).sort())
    expect(LightPalette.onImage).toBe(DarkPalette.onImage)
    expect(LightPalette.onAccent).not.toBe(DarkPalette.onAccent)
  })

  it("follows the device only when the system option is selected", () => {
    expect(resolveTheme("light", "dark")).toBe("light")
    expect(resolveTheme("dark", "light")).toBe("dark")
    expect(resolveTheme("system", "light")).toBe("light")
    expect(resolveTheme("system", "dark")).toBe("dark")
    expect(resolveTheme("system", null)).toBe("dark")
  })
})
