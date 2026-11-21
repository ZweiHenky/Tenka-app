import { useEffect, useState } from "react"
import { adsAreSuppressed, type AdCoverage } from "../ad-free"

// Shared by future administrative/public ad placements. Coverage always comes from
// the backend (public league owner), never from the visiting user's subscription.
export function useAdCoverage(coverage?: AdCoverage) {
  const [version, tick] = useState(0)
  useEffect(() => {
    if (!coverage?.validUntil || !coverage.adsSuppressed) return
    const remaining = Date.parse(coverage.validUntil) - Date.now()
    if (!Number.isFinite(remaining) || remaining <= 0) return
    const timer = setTimeout(() => tick((value) => value + 1), Math.min(remaining + 1, 2_147_483_647))
    return () => clearTimeout(timer)
  }, [coverage?.adsSuppressed, coverage?.validUntil, version])
  return adsAreSuppressed(coverage)
}
