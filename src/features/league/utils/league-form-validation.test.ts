import { describe, expect, it } from "vitest"
import { leagueFormErrors } from "./league-form-validation"

const validForm = {
  nombre: "Liga Central", ubicacionId: "u1", ubicacionLat: "", ubicacionLng: "",
  multiplesCanchas: false, canchas: [], usaArbitros: false, arbitroNombres: [],
  reglas: [], facebook: "", x: "", instagram: "", tiktok: "",
}

describe("leagueFormErrors", () => {
  it("permite guardar sin configurar las opciones avanzadas", () => {
    expect(leagueFormErrors(validForm)).toEqual({})
  })

  it("devuelve juntos los errores de nombre y ubicación y los limpia al corregir", () => {
    expect(leagueFormErrors({ ...validForm, nombre: " ", ubicacionId: "" })).toEqual({
      nombre: "El nombre es obligatorio", ubicacion: "Debes seleccionar una ubicación",
    })
    expect(leagueFormErrors({ ...validForm, ubicacionId: "", ubicacionLat: "0", ubicacionLng: "0" })).toEqual({})
  })

  it("asocia cada URL inválida a su propia red social", () => {
    const draft = { ...validForm, facebook: "facebook.com/liga", instagram: "http://instagram.com/liga" }
    expect(leagueFormErrors(draft)).toEqual({
      facebook: "Facebook debe ser una URL HTTPS válida",
      instagram: "Instagram debe ser una URL HTTPS válida",
    })
    expect(leagueFormErrors({ ...draft, facebook: "https://facebook.com/liga", instagram: "" })).toEqual({})
  })

  it("mantiene errores de reglas asociados a claves estables y detecta duplicados normalizados", () => {
    const reglas = [
      { key: "r1", titulo: " Puntualidad ", detalle: "Llegar a tiempo" },
      { key: "r2", titulo: "puntualidad", detalle: "" },
      { key: "r3", titulo: "", detalle: "Información" },
      { key: "r4", titulo: "", detalle: "" },
    ]
    const errors = leagueFormErrors({ ...validForm, reglas })
    expect(errors["regla:r1:titulo"]).toMatch(/repetirse/)
    expect(errors["regla:r2:titulo"]).toMatch(/repetirse/)
    expect(errors["regla:r2:detalle"]).toMatch(/detalle/)
    expect(errors["regla:r3:titulo"]).toMatch(/título/)
    expect(errors["regla:r4:titulo"]).toBeUndefined()
  })

  it("conserva la validación de canchas y árbitros al editar configuración avanzada", () => {
    expect(leagueFormErrors({ ...validForm, multiplesCanchas: true, usaArbitros: true })).toMatchObject({
      canchas: "Agrega al menos 2 canchas activas con nombre", arbitros: "Agrega al menos 2 árbitros",
    })
    expect(leagueFormErrors({ ...validForm, usaArbitros: true, arbitroNombres: ["Ana", " ana "] }).arbitros).toMatch(/repetirse/)
  })
})
