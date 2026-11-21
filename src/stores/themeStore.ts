import { create } from "zustand"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { createJSONStorage, persist } from "zustand/middleware"
import type { ThemePreference } from "@/constants/palettes"

interface ThemeState {
  theme: ThemePreference
  hasHydrated: boolean
  setTheme: (theme: ThemePreference) => void
  setHasHydrated: (value: boolean) => void
}

export const useThemeStore = create<ThemeState>()(persist((set) => ({
  theme: "system",
  hasHydrated: false,
  setTheme: (theme) => set({ theme }),
  setHasHydrated: (hasHydrated) => set({ hasHydrated }),
}), {
  name: "tenka-theme-preference",
  storage: createJSONStorage(() => AsyncStorage),
  partialize: (state) => ({ theme: state.theme }),
  merge: (persisted, current) => {
    const saved = (persisted as { theme?: unknown } | undefined)?.theme
    return { ...current, theme: saved === "light" || saved === "dark" || saved === "system" ? saved : current.theme }
  },
  onRehydrateStorage: (state) => () => state.setHasHydrated(true),
}))
