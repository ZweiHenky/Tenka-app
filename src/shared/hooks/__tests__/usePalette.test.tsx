// @vitest-environment jsdom
import { useState } from "react"
import { act, renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { usePalette } from "../usePalette"
import { useThemeStore } from "@/stores/themeStore"
import { DarkPalette, LightPalette } from "@/constants/palettes"

const mocks = vi.hoisted(() => ({ scheme: "light", getItem: vi.fn().mockResolvedValue(null), setItem: vi.fn().mockResolvedValue(undefined) }))
vi.mock("react-native", () => ({ useColorScheme: () => mocks.scheme }))
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: mocks.getItem, setItem: mocks.setItem, removeItem: vi.fn().mockResolvedValue(undefined) },
}))

beforeEach(async () => {
  await useThemeStore.persist.rehydrate()
  useThemeStore.setState({ theme: "system", hasHydrated: true })
  mocks.scheme = "light"
  vi.clearAllMocks()
  mocks.getItem.mockResolvedValue(null)
})

describe("live palette preference", () => {
  it("switches palettes without remounting or clearing local screen state", () => {
    const { result } = renderHook(() => {
      const palette = usePalette()
      const [draft, setDraft] = useState("Liga nueva")
      return { palette, draft, setDraft }
    })
    act(() => { result.current.setDraft("Liga editada"); useThemeStore.getState().setTheme("dark") })
    expect(result.current.palette).toBe(DarkPalette)
    act(() => { useThemeStore.getState().setTheme("light") })
    expect(result.current.palette).toBe(LightPalette)
    expect(result.current.draft).toBe("Liga editada")
  })

  it("responds to device changes and honors a manual override", () => {
    const { result, rerender } = renderHook(() => usePalette())
    expect(result.current).toBe(LightPalette)
    mocks.scheme = "dark"
    rerender()
    expect(result.current).toBe(DarkPalette)
    act(() => { useThemeStore.getState().setTheme("light") })
    expect(result.current).toBe(LightPalette)
  })

  it("restores a saved choice and persists no hydration flag", async () => {
    mocks.getItem.mockResolvedValue(JSON.stringify({ state: { theme: "light" }, version: 0 }))
    await act(async () => useThemeStore.persist.rehydrate())
    expect(useThemeStore.getState()).toMatchObject({ theme: "light", hasHydrated: true })
    act(() => { useThemeStore.getState().setTheme("dark") })
    const saved = JSON.parse(mocks.setItem.mock.lastCall?.[1] as string)
    expect(saved.state).toEqual({ theme: "dark" })
  })

  it("ignores an invalid stored preference", async () => {
    mocks.getItem.mockResolvedValue(JSON.stringify({ state: { theme: "invalid" }, version: 0 }))
    await act(async () => useThemeStore.persist.rehydrate())
    expect(useThemeStore.getState().theme).toBe("system")
  })
})
