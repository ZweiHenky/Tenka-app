import { useEffect, useRef, useState } from "react"
import { AppState } from "react-native"
import { usePathname } from "expo-router"
import { TourGuideOverlay, useTourGuide } from "@wrack/react-native-tour-guide"
import { usePresentationReservation } from "@/shared/hooks/useNativePresentation"

export default function ManagedTourOverlay() {
  const { isActive, endTour } = useTourGuide()
  const pathname = usePathname()
  const previousPath = useRef(pathname)
  const [foreground, setForeground] = useState(AppState.currentState === "active")
  const ownsPresentation = usePresentationReservation("tour", isActive && foreground)
  useEffect(() => {
    if (previousPath.current !== pathname && isActive) endTour()
    previousPath.current = pathname
  }, [pathname, isActive, endTour])
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => setForeground(state === "active"))
    return () => listener.remove()
  }, [])
  return ownsPresentation ? <TourGuideOverlay /> : null
}
