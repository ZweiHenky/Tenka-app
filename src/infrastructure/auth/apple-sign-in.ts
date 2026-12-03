import { Platform } from "react-native"
import { authClient } from "./client"

function appleError(code: string) {
  return Object.assign(new Error(code), { code })
}

export function isAppleSignInCancelled(error: unknown) {
  return typeof error === "object" && error !== null
    && "code" in error && error.code === "ERR_REQUEST_CANCELED"
}

export async function signInWithApple() {
  if (Platform.OS === "ios") {
    const apple = await import("expo-apple-authentication")
    if (!await apple.isAvailableAsync()) throw appleError("APPLE_SIGN_IN_UNAVAILABLE")
    const credential = await apple.signInAsync({
      requestedScopes: [apple.AppleAuthenticationScope.FULL_NAME, apple.AppleAuthenticationScope.EMAIL],
    })
    if (!credential.identityToken) throw appleError("APPLE_IDENTITY_TOKEN_MISSING")
    const { error } = await authClient.signIn.social({
      provider: "apple",
      idToken: {
        token: credential.identityToken,
        // Apple only supplies the name on the first authorization.
        user: credential.fullName ? {
          name: {
            firstName: credential.fullName.givenName ?? undefined,
            lastName: credential.fullName.familyName ?? undefined,
          },
        } : undefined,
      },
    })
    if (error) throw error
    // Verify the persisted session, rather than assuming Apple authorization
    // also means that the backend accepted the token and stored the cookie.
    const session = await authClient.getSession({ query: { disableCookieCache: true } })
    if (session.error) throw session.error
    if (!session.data?.session) throw appleError("APPLE_SESSION_MISSING")
    return
  }

  const { error } = await authClient.signIn.social({
    provider: "apple",
    callbackURL: "/(drawer)",
  })
  if (error) throw error
}
