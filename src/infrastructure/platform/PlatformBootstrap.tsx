import { useEffect } from "react"
import { AppState, Platform } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { api } from "@/infrastructure/api/client"
import { authClient } from "@/infrastructure/auth/client"
import { createPlatformReporter, mobilePlatform } from "./platformReporter"

export function PlatformBootstrap() {
  const { data: session, isPending, error } = authClient.useSession()
  const userId = session?.user?.id
  useEffect(() => {
    const platform = mobilePlatform(Platform.OS)
    if (!userId || isPending || error || !platform) return
    const controller = new AbortController()
    const report = createPlatformReporter({ userId, platform, signal: controller.signal, storage: AsyncStorage,
      send: (value, signal) => api.put("/api/users/me/platform", { platform: value }, { signal, timeout: 10_000 }),
    })
    if (AppState.currentState === "active") void report()
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void report()
    })
    return () => { controller.abort(); listener.remove() }
  }, [userId, isPending, error])
  return null
}
