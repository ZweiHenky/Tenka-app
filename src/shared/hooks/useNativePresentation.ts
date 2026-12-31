import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { nativePresentation, type NativePresentationKind, type PresentationLease } from "@/shared/utils/native-presentation"

export function useNativePresentation() {
  return useSyncExternalStore(nativePresentation.subscribe, nativePresentation.getSnapshot, () => null)
}

/** A React Modal is mounted only after it owns the shared native presentation slot. */
export function usePresentationReservation(kind: NativePresentationKind, requested: boolean) {
  const active = useNativePresentation()
  const lease = useRef<PresentationLease | null>(null)
  const [token] = useState(() => Symbol(kind))
  useEffect(() => {
    if (!requested) {
      lease.current?.releaseAfterDismissal()
      lease.current = null
      return
    }
    if (!lease.current) {
      const acquired = nativePresentation.acquire(kind, token)
      if (acquired) lease.current = acquired
    }
  }, [active, kind, requested, token])
  useEffect(() => () => { lease.current?.releaseAfterDismissal() }, [])
  return requested && active?.token === token
}
