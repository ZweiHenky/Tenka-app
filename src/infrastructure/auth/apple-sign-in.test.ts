import { beforeEach, describe, expect, it, vi } from "vitest"
import { isAppleSignInCancelled, signInWithApple } from "./apple-sign-in"

const mocks = vi.hoisted(() => ({
  platform: { OS: "ios" }, available: vi.fn(), authorize: vi.fn(), social: vi.fn(), session: vi.fn(),
}))
vi.mock("react-native", () => ({ Platform: mocks.platform }))
vi.mock("./client", () => ({ authClient: { signIn: { social: mocks.social }, getSession: mocks.session } }))
vi.mock("expo-apple-authentication", () => ({
  isAvailableAsync: mocks.available, signInAsync: mocks.authorize,
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.platform.OS = "ios"
  mocks.available.mockResolvedValue(true)
  mocks.authorize.mockResolvedValue({ identityToken: "apple-signed-token", fullName: { givenName: "Ana", familyName: "Pérez" } })
  mocks.social.mockResolvedValue({ data: { token: "session-token" }, error: null })
  mocks.session.mockResolvedValue({ data: { session: { id: "session" } }, error: null })
})

describe("Apple sign-in", () => {
  it("uses native authorization on iPhone and verifies the saved backend session", async () => {
    await signInWithApple()
    expect(mocks.authorize).toHaveBeenCalledWith({ requestedScopes: [0, 1] })
    expect(mocks.social).toHaveBeenCalledWith({ provider: "apple", idToken: {
      token: "apple-signed-token", user: { name: { firstName: "Ana", lastName: "Pérez" } },
    } })
    expect(mocks.session).toHaveBeenCalledWith({ query: { disableCookieCache: true } })
  })

  it("allows repeat authorizations without Apple returning the name again", async () => {
    mocks.authorize.mockResolvedValue({ identityToken: "repeat-token", fullName: null })
    await signInWithApple()
    expect(mocks.social).toHaveBeenCalledWith({ provider: "apple", idToken: { token: "repeat-token", user: undefined } })
  })

  it("distinguishes cancellation and never sends an incomplete authorization", async () => {
    const cancellation = { code: "ERR_REQUEST_CANCELED" }
    mocks.authorize.mockRejectedValue(cancellation)
    await expect(signInWithApple()).rejects.toBe(cancellation)
    expect(isAppleSignInCancelled(cancellation)).toBe(true)
    expect(isAppleSignInCancelled({ code: "ERR_REQUEST_FAILED" })).toBe(false)
    expect(mocks.social).not.toHaveBeenCalled()
  })

  it("rejects a missing identity token before contacting the backend", async () => {
    mocks.authorize.mockResolvedValue({ identityToken: null })
    await expect(signInWithApple()).rejects.toMatchObject({ code: "APPLE_IDENTITY_TOKEN_MISSING" })
    expect(mocks.social).not.toHaveBeenCalled()
  })

  it("surfaces rejected tokens instead of reporting a successful sign-in", async () => {
    const error = { code: "INVALID_ID_TOKEN" }
    mocks.social.mockResolvedValue({ error })
    await expect(signInWithApple()).rejects.toBe(error)
    expect(mocks.session).not.toHaveBeenCalled()
  })

  it("reports a lost session cookie after a successful token exchange", async () => {
    mocks.session.mockResolvedValue({ data: null, error: null })
    await expect(signInWithApple()).rejects.toMatchObject({ code: "APPLE_SESSION_MISSING" })
  })

  it("surfaces session verification errors", async () => {
    const error = { message: "Failed to fetch" }
    mocks.session.mockResolvedValue({ data: null, error })
    await expect(signInWithApple()).rejects.toBe(error)
  })

  it("reports unavailable native authorization without falling back silently to Safari", async () => {
    mocks.available.mockResolvedValue(false)
    await expect(signInWithApple()).rejects.toMatchObject({ code: "APPLE_SIGN_IN_UNAVAILABLE" })
    expect(mocks.authorize).not.toHaveBeenCalled()
    expect(mocks.social).not.toHaveBeenCalled()
  })

  it("keeps browser sign-in on other platforms", async () => {
    mocks.platform.OS = "android"
    await signInWithApple()
    expect(mocks.available).not.toHaveBeenCalled()
    expect(mocks.social).toHaveBeenCalledWith({ provider: "apple", callbackURL: "/(drawer)" })
  })
})
