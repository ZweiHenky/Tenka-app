import { describe, expect, it } from 'vitest'
import { EMPTY_MATCH_REGISTRATION, matchRegistration, registrationPreferences } from './match-registration'
import { buildDivisionPayload, EMPTY_DIVISION_FORM, hydrateDivisionForm } from './division-form'
import { divisionWriteCommitted } from './division-write-check'
import type { Division } from '@/domain/interfaces/league'

describe('registro de partidos', () => {
  it('sin asistencias no permite goleo, tarjetas ni exigir mínimo, aunque conserve sus preferencias', () => {
    const stored = { registrarParticipaciones: false, registrarGoleo: true, registrarTarjetas: true, minPartidosEliminatoria: 4 }
    expect(matchRegistration(stored)).toEqual({ asistencias: false, goleadores: false, tarjetas: false, minimo: 0 })
    expect(registrationPreferences(stored)).toEqual(stored)
    expect(matchRegistration({ ...stored, registrarParticipaciones: true })).toEqual({ asistencias: true, goleadores: true, tarjetas: true, minimo: 4 })
  })

  it('con asistencias permite seleccionar goleadores y tarjetas de forma independiente', () => {
    expect(matchRegistration({ registrarParticipaciones: true, registrarGoleo: false, registrarTarjetas: true }))
      .toEqual({ asistencias: true, goleadores: false, tarjetas: true, minimo: 0 })
    expect(matchRegistration({ registrarParticipaciones: true, registrarGoleo: true, registrarTarjetas: false }))
      .toEqual({ asistencias: true, goleadores: true, tarjetas: false, minimo: 0 })
  })

  it('crea divisiones con registro desactivado y tolera un backend anterior sin registrarTarjetas', () => {
    expect(registrationPreferences(null)).toEqual(EMPTY_MATCH_REGISTRATION)
    expect(matchRegistration({ registrarParticipaciones: true, registrarGoleo: true }).tarjetas).toBe(true)
    expect(buildDivisionPayload(EMPTY_DIVISION_FORM, { ligaId: 'l1', isEdit: false })).toMatchObject(EMPTY_MATCH_REGISTRATION)
  })

  it('el formulario conserva preferencias dependientes al editar con asistencias apagadas', () => {
    const division = { ...EMPTY_DIVISION_FORM, id: 'd1', registrarParticipaciones: false, registrarGoleo: true, registrarTarjetas: true, minPartidosEliminatoria: 5, premios: [], maxEquipos: 10, arbitraje: 0, duracionPartido: 60, descanso: 0 } as unknown as Division
    const form = hydrateDivisionForm(division, [])
    const payload = buildDivisionPayload(form, { ligaId: 'l1', isEdit: true })
    expect(payload).toMatchObject({ registrarParticipaciones: false, registrarGoleo: true, registrarTarjetas: true, minPartidosEliminatoria: 5 })
    expect(divisionWriteCommitted({ registrarTarjetas: false }, division)).toBe(false)
    expect(divisionWriteCommitted({ registrarTarjetas: true }, division)).toBe(true)
  })
})
