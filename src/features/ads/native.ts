// Web, iOS and tests never import the Android native module.
export type AdsSdk = typeof import("react-native-google-mobile-ads")
export async function initializeAds(): Promise<AdsSdk | null> { return null }
export function prepareInterstitial(_sdk: AdsSdk, _live: boolean) {}
export function discardInterstitial() {}
export async function showInterstitial(_onOpened: () => void): Promise<void> {}
export async function openAdPrivacy(): Promise<void> {}
