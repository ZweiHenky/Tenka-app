export function parsePlayerCode(value: string): string | null {
  const code = value.trim().replace(/^tenka:jugador:/i, "").toUpperCase()
  return /^[A-F0-9]{32}$/.test(code) ? code : null
}
