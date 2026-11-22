export interface MatchRegistrationSettings {
  registrarParticipaciones: boolean
  registrarGoleo: boolean
  registrarTarjetas: boolean
  minPartidosEliminatoria: number
}

type RegistrationSource = Partial<MatchRegistrationSettings> | null | undefined

export const EMPTY_MATCH_REGISTRATION: MatchRegistrationSettings = {
  registrarParticipaciones: false,
  registrarGoleo: false,
  registrarTarjetas: false,
  minPartidosEliminatoria: 0,
}

/** Stored preferences survive disabling attendance. Older servers inherit cards from attendance. */
export function registrationPreferences(source: RegistrationSource): MatchRegistrationSettings {
  if (!source) return { ...EMPTY_MATCH_REGISTRATION }
  return {
    registrarParticipaciones: source.registrarParticipaciones === true,
    registrarGoleo: source.registrarGoleo !== false,
    registrarTarjetas: source.registrarTarjetas ?? source.registrarParticipaciones === true,
    minPartidosEliminatoria: source.minPartidosEliminatoria ?? 0,
  }
}

export function matchRegistration(source: RegistrationSource) {
  const preferences = registrationPreferences(source)
  const asistencias = preferences.registrarParticipaciones
  return {
    asistencias,
    goleadores: asistencias && preferences.registrarGoleo,
    tarjetas: asistencias && preferences.registrarTarjetas,
    minimo: asistencias ? preferences.minPartidosEliminatoria : 0,
  }
}
