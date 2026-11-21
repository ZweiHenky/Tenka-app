import { validateCourtConfig, type CourtDraft } from "./court-config"
import { buildLeagueSocialPayload, LEAGUE_SOCIAL_FIELDS, type LeagueSocialForm } from "./social-links"

interface LeagueFormDraft extends LeagueSocialForm {
  nombre: string
  ubicacionId: string
  ubicacionLat: string
  ubicacionLng: string
  multiplesCanchas: boolean
  canchas: CourtDraft[]
  usaArbitros: boolean
  arbitroNombres: string[]
  reglas: { key: string; titulo: string; detalle: string }[]
}

export function leagueFormErrors(form: LeagueFormDraft): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!form.nombre.trim()) errors.nombre = "El nombre es obligatorio"
  if (!form.ubicacionId && !(form.ubicacionLat && form.ubicacionLng)) errors.ubicacion = "Debes seleccionar una ubicación"
  const courtError = validateCourtConfig(form.multiplesCanchas, form.canchas)
  if (courtError) errors.canchas = courtError
  for (const court of form.canchas) {
    const name = court.nombre.trim().toLocaleLowerCase("es")
    if (form.multiplesCanchas && court.activa && !name) errors[`cancha:${court.key}`] = "Escribe el nombre de esta cancha"
    else if (name && form.canchas.some((other) => other.key !== court.key && other.nombre.trim().toLocaleLowerCase("es") === name)) errors[`cancha:${court.key}`] = "Los nombres de las canchas no pueden repetirse"
  }
  const referees = form.arbitroNombres.map((name) => name.trim()).filter(Boolean)
  if (form.usaArbitros && referees.length < 2) errors.arbitros = "Agrega al menos 2 árbitros"
  else if (new Set(referees.map((name) => name.toLocaleLowerCase())).size !== referees.length) errors.arbitros = "Los nombres de los árbitros no pueden repetirse"
  const rules = form.reglas.filter((rule) => rule.titulo.trim() || rule.detalle.trim())
  if (rules.length > 30) errors.reglas = "Máximo 30 reglas o directivas"
  for (const rule of rules) {
    if (!rule.titulo.trim()) errors[`regla:${rule.key}:titulo`] = "Cada regla necesita un título"
    else if (rules.some((other) => other.key !== rule.key && other.titulo.trim().toLocaleLowerCase() === rule.titulo.trim().toLocaleLowerCase())) errors[`regla:${rule.key}:titulo`] = "Los títulos de las reglas no pueden repetirse"
    if (!rule.detalle.trim()) errors[`regla:${rule.key}:detalle`] = "Cada regla necesita un detalle"
  }
  for (const field of LEAGUE_SOCIAL_FIELDS) {
    const result = buildLeagueSocialPayload({ facebook: "", x: "", instagram: "", tiktok: "", [field]: form[field] }, false)
    if (result.error) errors[field] = result.error
  }
  return errors
}
