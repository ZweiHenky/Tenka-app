import { describe, expect, it } from "vitest"
import { firstFormError } from "../first-form-error"

describe("firstFormError", () => {
  it("sigue el orden visual aunque las validaciones se hayan insertado en otro orden", () => {
    expect(firstFormError({ premios: "Falta título", nombre: "Falta nombre" }, ["nombre", "premios"])).toBe("nombre")
  })
  it("conserva las claves dinámicas y no selecciona campos corregidos", () => {
    expect(firstFormError({ nombre: undefined, "regla:r2:titulo": "Falta título" }, ["nombre", "ubicacion"])).toBe("regla:r2:titulo")
    expect(firstFormError({}, ["nombre"])).toBeUndefined()
  })
})
