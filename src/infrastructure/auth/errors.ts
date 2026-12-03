import { isRateLimitError, rateLimitMessage } from "@/infrastructure/api/rate-limit"
import { applyCapturedAuthRateLimit } from "@/infrastructure/auth/rate-limit"

type AuthErrorLike = {
  code?: string
  message?: string
  status?: number
  statusCode?: number
  statusText?: string
  retryAfterSeconds?: number
}

const AUTH_MESSAGES: Record<string, string> = {
  INVALID_OTP: "El código de verificación es incorrecto.",
  OTP_EXPIRED: "El código expiró. Solicita uno nuevo.",
  TOO_MANY_ATTEMPTS: "Demasiados intentos. Inténtalo más tarde.",
  INVALID_PHONE_NUMBER: "El número de teléfono no es válido.",
  PHONE_NUMBER_EXIST: "Este número ya está vinculado a otra cuenta.",
  POPUP_CLOSED: "Se cerró el inicio de sesión antes de completarse.",
  ACCESS_DENIED: "No se autorizó el inicio de sesión.",
  ERR_REQUEST_CANCELED: "Se canceló el inicio de sesión con Apple.",
  ERR_REQUEST_FAILED: "Apple no pudo completar la autorización. Inténtalo de nuevo.",
  ERR_REQUEST_UNKNOWN: "Apple no pudo completar la autorización. Inténtalo de nuevo.",
  ERR_REQUEST_NOT_HANDLED: "El dispositivo no pudo procesar el inicio de sesión con Apple.",
  ERR_INVALID_RESPONSE: "Apple devolvió una respuesta no válida. Inténtalo de nuevo.",
  APPLE_SIGN_IN_UNAVAILABLE: "El inicio de sesión con Apple no está disponible en este dispositivo.",
  APPLE_IDENTITY_TOKEN_MISSING: "Apple no devolvió la autorización necesaria. Inténtalo de nuevo.",
  APPLE_SESSION_MISSING: "Apple autorizó el acceso, pero no se pudo guardar tu sesión en Tenka. Inténtalo de nuevo.",
  INVALID_ID_TOKEN: "No se pudo validar la autorización de Apple. Inténtalo de nuevo; si continúa, contacta a soporte.",
}

export function getAuthErrorMessage(error: unknown, fallback: string): string {
  if (!error || typeof error !== "object") return fallback

  const authError = error as AuthErrorLike
  applyCapturedAuthRateLimit(authError)
  if (isRateLimitError(authError)) return rateLimitMessage(authError.retryAfterSeconds)
  if (authError.code && AUTH_MESSAGES[authError.code]) return AUTH_MESSAGES[authError.code]

  const message = authError.message || authError.statusText
  if (!message) return fallback
  if (/cancel|closed|dismiss/i.test(message)) return "Se canceló el inicio de sesión."
  if (/network|fetch/i.test(message)) return "No se pudo conectar. Revisa tu conexión e inténtalo de nuevo."
  return message
}
