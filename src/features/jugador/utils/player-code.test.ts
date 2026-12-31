import { describe, expect, it } from "vitest"
import { parsePlayerCode } from "./player-code"

describe("public player codes", () => {
  const code = "0123456789ABCDEF0123456789ABCDEF"
  it("accepts a code or a typed player QR", () => {
    expect(parsePlayerCode(` ${code.toLowerCase()} `)).toBe(code)
    expect(parsePlayerCode(`tenka:jugador:${code}`)).toBe(code)
  })
  it("rejects phones, CURP, foreign QR payloads and arbitrary URLs", () => {
    for (const value of ["+525512345678", "GODE561231HDFRRN00", `tenka:equipo:${code}`, `https://example.test/${code}`]) expect(parsePlayerCode(value)).toBeNull()
  })
})
