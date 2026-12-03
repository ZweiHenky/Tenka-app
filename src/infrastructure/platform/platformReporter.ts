export type MobilePlatform = "ANDROID" | "IOS"
const DAY = 24 * 60 * 60 * 1000

export function mobilePlatform(os: string): MobilePlatform | null {
  return os === "android" ? "ANDROID" : os === "ios" ? "IOS" : null
}

/** Best-effort telemetry: persist only successful reports, never delay navigation. */
export function createPlatformReporter(options: {
  userId: string
  platform: MobilePlatform
  signal: AbortSignal
  storage: { getItem: (key: string) => Promise<string | null>; setItem: (key: string, value: string) => Promise<void> }
  send: (platform: MobilePlatform, signal: AbortSignal) => Promise<unknown>
  now?: () => number
}) {
  const now = options.now ?? Date.now
  const key = `platform-observed-v1:${options.platform}:${encodeURIComponent(options.userId)}`
  let busy = false
  let retryAfter = 0
  let acknowledgedAt: number | null = null
  return async () => {
    if (busy || options.signal.aborted || now() < retryAfter) return
    busy = true
    try {
      let saved: string | null = null
      try { saved = await options.storage.getItem(key) } catch { /* Storage failure must not prevent detection. */ }
      if (options.signal.aborted) return
      const timestamp = acknowledgedAt ?? (saved ? Number(saved) : NaN)
      const elapsed = now() - timestamp
      if (Number.isFinite(timestamp) && elapsed >= 0 && elapsed < DAY) return
      await options.send(options.platform, options.signal)
      if (options.signal.aborted) return
      acknowledgedAt = now()
      try { await options.storage.setItem(key, String(acknowledgedAt)) } catch { /* In-memory throttle still applies. */ }
    } catch {
      // Retry on a later foreground/open, without a background timer or a retry loop.
      retryAfter = now() + 60_000
    } finally { busy = false }
  }
}
