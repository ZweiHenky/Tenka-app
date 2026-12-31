export type NativePresentationKind = "tour" | "ad-consent" | "ad-privacy" | "interstitial" | "notifications" | "purchase" | "authentication"
export interface PresentationLease {
  token: symbol
  release: () => void
  releaseAfterDismissal: () => void
}

export class NativePresentationBusyError extends Error {
  constructor() {
    super("Espera a que se cierre la ventana actual e inténtalo de nuevo.")
    this.name = "NativePresentationBusyError"
  }
}

/** Synchronous ownership prevents two native presenters from racing in the same React commit. */
export function createNativePresentationCoordinator() {
  let active: { kind: NativePresentationKind; token: symbol } | null = null
  const listeners = new Set<() => void>()
  const publish = () => listeners.forEach((listener) => listener())
  const acquire = (kind: NativePresentationKind, token = Symbol(kind)): PresentationLease | null => {
    if (active) return null
    let dismissing = false
    active = { kind, token }
    publish()
    const release = () => {
      if (active?.token !== token) return
      active = null
      publish()
    }
    return { token, release, releaseAfterDismissal: () => {
      if (dismissing) return
      dismissing = true
      // Native callbacks can resolve before UIKit has dismissed the controller.
      setTimeout(release, 350)
    } }
  }
  return {
    getSnapshot: () => active,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    acquire,
    async run<T>(kind: NativePresentationKind, operation: () => Promise<T>): Promise<T> {
      const lease = acquire(kind)
      if (!lease) throw new NativePresentationBusyError()
      try { return await operation() } finally { lease.releaseAfterDismissal() }
    },
  }
}

export const nativePresentation = createNativePresentationCoordinator()
