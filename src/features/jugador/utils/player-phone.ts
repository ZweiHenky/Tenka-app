import type { Jugador } from "@/domain/interfaces/player"

export function normalizedPhone(value: string) {
  const digits = value.replace(/[\s().-]/g, "")
  if (/^\d{10}$/.test(digits)) return `+52${digits}`
  if (/^\+?52\d{10}$/.test(digits)) return digits.startsWith("+") ? digits : `+${digits}`
  return /^\+(?!52)[1-9]\d{7,14}$/.test(digits) ? digits : null
}

export function needsPhone(player: Jugador) {
  return !(player.telefonoRegistrado ?? !!normalizedPhone(player.telefono ?? ""))
}

export function pendingTeamPhones(players: Jugador[], teamId: string) {
  return players.filter((player) => player.equipoGestorId === teamId && needsPhone(player))
}
