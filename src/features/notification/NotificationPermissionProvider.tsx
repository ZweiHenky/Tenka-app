import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { AppState, Linking } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { OneSignal } from "react-native-onesignal"
import { usePathname } from "expo-router"
import { useTourGuide } from "@wrack/react-native-tour-guide"
import { initializeOneSignal } from "@/infrastructure/notifications/oneSignalRuntime"
import { activateNotificationPermission, shouldInviteNotifications, type NotificationPermissionState } from "@/infrastructure/notifications/notificationPermission"
import ConfirmationModal from "@/shared/components/ConfirmationModal"
import { useToast } from "@/shared/components/Toast"
import { useBlockAds } from "@/features/ads/context"
import { useNativePresentation } from "@/shared/hooks/useNativePresentation"
import { nativePresentation } from "@/shared/utils/native-presentation"

const INTRO_KEY = "notification-permission-intro-v1"

async function readPermission(): Promise<NotificationPermissionState> {
  const [granted, canRequest, optedIn] = await Promise.all([
    OneSignal.Notifications.getPermissionAsync(),
    OneSignal.Notifications.canRequestPermission(),
    OneSignal.User.pushSubscription.getOptedInAsync(),
  ])
  return { granted, canRequest, optedIn }
}

interface PermissionContext {
  available: boolean | null
  state: NotificationPermissionState | null
  error: boolean
  busy: boolean
  blockHomeTour: boolean
  refresh: () => Promise<void>
  activate: () => Promise<void>
}

const Context = createContext<PermissionContext | null>(null)

export function useNotificationPermission() {
  const context = useContext(Context)
  if (!context) throw new Error("NotificationPermissionProvider no está montado")
  return context
}

export function NotificationPermissionProvider({ children }: { children: ReactNode }) {
  const [available, setAvailable] = useState<boolean | null>(null)
  const [state, setState] = useState<NotificationPermissionState | null>(null)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [intro, setIntro] = useState<"loading" | "pending" | "visible" | "done">("loading")
  const [active, setActive] = useState(AppState.currentState === "active")
  const busyRef = useRef(false)
  const optInOnReturn = useRef(false)
  const revision = useRef(0)
  const pathname = usePathname()
  const { isActive: tourActive } = useTourGuide()
  const nativeWindow = useNativePresentation()
  const toast = useToast()
  useBlockAds(intro === "loading" || (pathname === "/" && intro !== "done") || busy)

  const rememberIntro = useCallback(() => {
    void AsyncStorage.setItem(INTRO_KEY, "seen").catch(() => {
      // Still suppress repeats for the current session if storage is temporarily unavailable.
    })
  }, [])

  const refresh = useCallback(async () => {
    if (!initializeOneSignal()) return
    const current = ++revision.current
    try {
      const next = await readPermission()
      if (current !== revision.current) return
      if (optInOnReturn.current && next.granted) {
        optInOnReturn.current = false
        OneSignal.User.pushSubscription.optIn()
      }
      setState(next)
      setError(false)
    } catch {
      if (current === revision.current) setError(true)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const ready = initializeOneSignal()
    void Promise.resolve().then(async () => {
      if (cancelled) return
      setAvailable(ready)
      if (!ready) {
        setIntro("done")
        return
      }
      const [seen, next] = await Promise.all([AsyncStorage.getItem(INTRO_KEY), readPermission()])
      if (cancelled) return
      setState(next)
      setIntro(shouldInviteNotifications(seen === "seen", next) ? "pending" : "done")
    }).catch(() => {
      if (cancelled) return
      setError(true)
      setIntro("done")
    })
    if (!ready) return () => { cancelled = true }
    const changed = () => { void refresh() }
    const appState = AppState.addEventListener("change", (value) => {
      setActive(value === "active")
      if (value === "active") void refresh()
    })
    OneSignal.Notifications.addEventListener("permissionChange", changed)
    OneSignal.User.pushSubscription.addEventListener("change", changed)
    return () => {
      cancelled = true
      appState.remove()
      OneSignal.Notifications.removeEventListener("permissionChange", changed)
      OneSignal.User.pushSubscription.removeEventListener("change", changed)
    }
  }, [refresh])

  useEffect(() => {
    if (intro !== "pending" || pathname !== "/" || !active || tourActive || nativeWindow) return
    const timer = setTimeout(() => {
      setIntro(state?.granted ? "done" : "visible")
      rememberIntro()
    }, 600)
    return () => clearTimeout(timer)
  }, [intro, pathname, active, tourActive, nativeWindow, state?.granted, rememberIntro])

  const activate = useCallback(async () => {
    if (busyRef.current || !initializeOneSignal()) return
    busyRef.current = true
    setBusy(true)
    setIntro("done")
    rememberIntro()
    try {
      // Let the explanatory modal dismiss before presenting the native permission dialog.
      await new Promise<void>((resolve) => setTimeout(resolve, 350))
      const result = await nativePresentation.run("notifications", () => activateNotificationPermission({
        getState: readPermission,
        requestPermission: () => OneSignal.Notifications.requestPermission(false),
        openSettings: () => {
          optInOnReturn.current = true
          return Linking.openSettings()
        },
        optIn: () => OneSignal.User.pushSubscription.optIn(),
      }))
      if (result !== "settings") optInOnReturn.current = false
      await refresh()
      if (result === "denied") toast.info("Puedes activar las notificaciones después desde Configuración.")
    } catch {
      optInOnReturn.current = false
      toast.error("No se pudieron activar las notificaciones. Intenta de nuevo.")
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [refresh, rememberIntro, toast])

  return (
    <Context.Provider value={{ available, state, error, busy, blockHomeTour: intro !== "done" || busy || !!nativeWindow, refresh, activate }}>
      {children}
      <ConfirmationModal
        visible={intro === "visible" && pathname === "/" && active && !tourActive && !nativeWindow}
        title="Activa las notificaciones"
        message="Recibe avisos de jornadas y actualizaciones de las divisiones que sigues. Puedes cambiar el permiso después en Configuración."
        confirmLabel="Activar notificaciones"
        cancelLabel="Ahora no"
        variant="default"
        onConfirm={() => { void activate() }}
        onClose={() => { rememberIntro(); setIntro("done") }}
      />
    </Context.Provider>
  )
}
