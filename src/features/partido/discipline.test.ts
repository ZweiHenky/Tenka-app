import { describe, expect, it } from 'vitest'
import { normalizedTarjetas, tarjetaLabel, tarjetasDeParticipantes, tarjetasFromParticipaciones } from './discipline'

describe('tarjetas por asistencia', () => {
  it('recupera tarjetas de participantes históricos y tolera servidores sin los campos nuevos', () => {
    expect(tarjetasFromParticipaciones([
      { ladoMarcador: 'LOCAL', jugadorId: 'p1', amarillas: 2, rojaDirecta: false },
      { ladoMarcador: 'VISITANTE', jugadorId: 'p2' },
      { ladoMarcador: 'VISITANTE', jugadorId: 'p3', amarillas: 0, rojaDirecta: true },
    ])).toEqual([
      { ladoMarcador: 'LOCAL', jugadorId: 'p1', amarillas: 2, rojaDirecta: false },
      { ladoMarcador: 'VISITANTE', jugadorId: 'p3', amarillas: 0, rojaDirecta: true },
    ])
  })

  it('quitar una asistencia o cambiar de equipo retira sus tarjetas del borrador', () => {
    const cards = [{ ladoMarcador: 'LOCAL' as const, jugadorId: 'p1', amarillas: 1, rojaDirecta: false }]
    expect(tarjetasDeParticipantes(cards, [])).toEqual([])
    expect(tarjetasDeParticipantes(cards, [{ ladoMarcador: 'VISITANTE', jugadorId: 'p1' }])).toEqual([])
  })

  it('distingue una expulsión por doble amarilla de una roja directa', () => {
    expect(tarjetaLabel({ amarillas: 2 })).toContain('doble amarilla')
    expect(tarjetaLabel({ amarillas: 1, rojaDirecta: true })).toBe('1 amarilla · Roja directa · Expulsado')
  })

  it('compara tarjetas por contenido para recuperar un guardado con respuesta perdida', () => {
    const cards = [
      { ladoMarcador: 'LOCAL' as const, jugadorId: 'p1', amarillas: 2, rojaDirecta: false },
      { ladoMarcador: 'VISITANTE' as const, jugadorId: 'p2', amarillas: 0, rojaDirecta: true },
    ]
    expect(normalizedTarjetas(cards)).toBe(normalizedTarjetas([...cards].reverse()))
    expect(normalizedTarjetas(cards)).not.toBe(normalizedTarjetas([{ ...cards[0], amarillas: 1 }, cards[1]]))
  })
})
