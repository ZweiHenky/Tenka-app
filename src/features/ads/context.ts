import { createContext, useContext, useEffect } from "react"
import type { AdsSdk } from "./native"
import type { AdOpportunity } from "./policy"

export const AdsContext = createContext({
  sdk: null as AdsSdk | null, live: false, bannerAllowed: false,
  opportunity: async (_kind: AdOpportunity) => {}, privacy: async () => {},
  blockPresentation: (): (() => void) => () => {},
})
export const useAds = () => useContext(AdsContext)

/** Hide advertising while a modal/form is being used; cleanup supports stacked sheets. */
export function useBlockAds(visible: boolean) {
  const { blockPresentation } = useAds()
  useEffect(() => {
    if (visible) return blockPresentation()
  }, [visible, blockPresentation])
}
