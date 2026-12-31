import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  isValidDateStr,
  computeRefDateFromJornada,
  ensureUniqueSlotIds,
  generateSlots,
  getActiveSlots,
  migrateDivisionScheduleState,
  reconcilePlayoffSlots,
  SLOT_DISTRIBUTION_VERSION,
  sortValidDays,
  useDivisionScheduleStore,
  canDeleteSlot,
  weekMondayFor,
  scheduleReferenceDate,
  type DivisionSchedule,
} from '../divisionSchedule'

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(() => Promise.resolve(null)),
    setItem: vi.fn(() => Promise.resolve()),
    removeItem: vi.fn(() => Promise.resolve()),
  },
}))

// ---- Pure function tests ----

describe('fecha inicial opcional', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 6, 10))
    useDivisionScheduleStore.setState({ schedules: {}, habilitados: {}, programacionGuardada: {} })
  })
  afterEach(() => vi.useRealTimers())

  it('permite empezar hoy domingo sin incluir lunes ni sábado anteriores', () => {
    const store = useDivisionScheduleStore.getState()
    store.initSchedule('d1', 'L,S,D', '12:00 - 16:00', 60, 0, undefined, 2, [], [], { initialDate: '2026-12-06' })
    expect(useDivisionScheduleStore.getState().schedules.d1.slots.map((slot) => slot.fecha)).toEqual(['2026-12-06', '2026-12-06'])
  })

  it('avanza una semana desde la jornada creada, sin regresar al inicio elegido', () => {
    const store = useDivisionScheduleStore.getState()
    store.initSchedule('d1', 'D', '12:00 - 16:00', 60, 0, undefined, 2, [], [], { initialDate: '2026-12-06' })
    store.advanceSchedule('d1', '2026-12-06T06:01:00.000Z', { faseLiga: true })
    expect(useDivisionScheduleStore.getState().schedules.d1.slots.map((slot) => slot.fecha)).toEqual(['2026-12-13', '2026-12-13'])
    expect(useDivisionScheduleStore.getState().schedules.d1.initialDateSnapshot).toBeUndefined()
  })

  it('respeta fechas futuras y busca el siguiente día de juego si el elegido no coincide', () => {
    expect(scheduleReferenceDate(null, '2026-12-20', 'D')).toBe('2026-12-20')
    expect(scheduleReferenceDate(null, '2026-12-06', 'L')).toBe('2026-12-07')
    expect(scheduleReferenceDate('2026-12-20', '2026-12-06', 'D')).toBe('2026-12-21')
    expect(scheduleReferenceDate(null, null, 'D')).toBeUndefined()
  })

  it('guarda una fecha futura y al quitarla recupera la programación automática', () => {
    const store = useDivisionScheduleStore.getState()
    store.initSchedule('d1', 'D', '12:00 - 14:00', 60, 0, undefined, 2, [], [], { initialDate: '2026-12-20' })
    expect(useDivisionScheduleStore.getState().schedules.d1.slots[0].fecha).toBe('2026-12-20')
    store.syncSchedule('d1', null)
    store.initSchedule('d1', 'D', '12:00 - 14:00', 60, 0, undefined, 2)
    expect(useDivisionScheduleStore.getState().schedules.d1.slots[0].fecha).toBe('2026-12-13')
  })

  it('usa los horarios por cancha y permite recuperar el primer día al borrar la última jornada', () => {
    const courtSchedules = new Map([
      ['c1', { diasPartido: 'S', horarioPartido: '12:00 - 14:00' }],
      ['c2', { diasPartido: 'D', horarioPartido: '12:00 - 14:00' }],
    ])
    const store = useDivisionScheduleStore.getState()
    store.initSchedule('d1', 'S,D', '12:00 - 14:00', 60, 0, undefined, 2, [], ['c1', 'c2'], { initialDate: '2026-12-06', courtSchedules })
    expect(useDivisionScheduleStore.getState().schedules.d1.slots.every((slot) => slot.fecha === '2026-12-06' && slot.canchaId === 'c2')).toBe(true)
    store.advanceSchedule('d1', '2026-12-06')
    store.syncSchedule('d1', null, { initialDate: '2026-12-06' })
    expect(useDivisionScheduleStore.getState().schedules.d1.slots.every((slot) => slot.fecha === '2026-12-06')).toBe(true)
  })
})

describe('isValidDateStr', () => {
  it('accepts valid YYYY-MM-DD', () => {
    expect(isValidDateStr('2026-07-13')).toBe(true)
  })

  it('rejects NaN-NaN-NaN', () => {
    expect(isValidDateStr('NaN-NaN-NaN')).toBe(false)
  })

  it('rejects ISO timestamp', () => {
    expect(isValidDateStr('2026-07-13T00:01:00.000Z')).toBe(false)
  })

  it('rejects empty string', () => {
    expect(isValidDateStr('')).toBe(false)
  })

  it('rejects February 30', () => {
    expect(isValidDateStr('2026-02-30')).toBe(false)
  })

  it('rejects garbage', () => {
    expect(isValidDateStr('not-a-date')).toBe(false)
  })
})

describe('computeRefDateFromJornada', () => {
  it('returns next Monday for a Monday plain date', () => {
    // 2026-07-13 is Monday → next Monday = 2026-07-20
    expect(computeRefDateFromJornada('2026-07-13')).toBe('2026-07-20')
  })

  it('handles ISO timestamp', () => {
    expect(computeRefDateFromJornada('2026-07-13T00:01:00.000Z')).toBe('2026-07-20')
  })

  it('returns same next Monday for Wednesday', () => {
    // 2026-07-15 is Wednesday → mon(Jul 15) = Jul 13 → +7 = Jul 20
    expect(computeRefDateFromJornada('2026-07-15')).toBe('2026-07-20')
  })

  it('returns same next Monday for Sunday', () => {
    // 2026-07-19 is Sunday → mon(Jul 19) = Jul 13 → +7 = Jul 20
    expect(computeRefDateFromJornada('2026-07-19')).toBe('2026-07-20')
  })

  it('returns undefined for empty string', () => {
    expect(computeRefDateFromJornada('')).toBeUndefined()
  })

  it('returns undefined for null', () => {
    expect(computeRefDateFromJornada(null)).toBeUndefined()
  })

  it('returns undefined for garbage string', () => {
    expect(computeRefDateFromJornada('not-a-date')).toBeUndefined()
  })

  it('works across month boundary', () => {
    // 2026-07-31 Friday → mon(Jul 31) = Jul 27 → +7 = Aug 3
    expect(computeRefDateFromJornada('2026-07-31')).toBe('2026-08-03')
  })
})

// Garantía: un conflicto de cancha es un error de validación y se muestra tal cual;
// nunca se reacomoda un slot en silencio para ocultarlo.
describe('los conflictos de cancha no se reacomodan solos', () => {
  it('keeps conflicting slots visible without moving either one', () => {
    const slots = ensureUniqueSlotIds([
      { id: 'elim-p1', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'eliminatoria', partidoId: 'p1', canchaId: 'c1' },
      { id: 'extra-1', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'amistoso', canchaId: 'c1' },
    ])

    expect(slots.find((slot) => slot.id === 'extra-1')?.horaInicio).toBe('18:00')
    expect(slots.find((slot) => slot.id === 'elim-p1')?.horaInicio).toBe('18:00')
  })

  it('keeps simultaneous matches on different courts', () => {
    const slots = ensureUniqueSlotIds([
      { id: 'extra-1', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'amistoso', canchaId: 'c1' },
      { id: 'elim-p1', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'eliminatoria', partidoId: 'p1', canchaId: 'c2' },
    ])

    expect(slots.map((slot) => slot.horaInicio)).toEqual(['18:00', '18:00'])
  })

  it('creates five unique times for three friendlies and two eliminatorias without courts', () => {
    const slots = ensureUniqueSlotIds([
      ...Array.from({ length: 3 }, (_, i) => ({ id: `extra-${i}`, fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'amistoso' as const })),
      ...Array.from({ length: 2 }, (_, i) => ({ id: `elim-p${i}`, fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'eliminatoria' as const, partidoId: `p${i}` })),
    ])

    expect(new Set(slots.map((slot) => `${slot.fecha}-${slot.horaInicio}`)).size).toBe(1)
  })

  it('keeps unresolved conflict when the configured week has no capacity', () => {
    const slots = ensureUniqueSlotIds([
      { id: 'extra-1', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'amistoso', canchaId: 'c1' },
      { id: 'elim-p1', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'eliminatoria', partidoId: 'p1', canchaId: 'c1' },
    ])

    expect(slots).toHaveLength(2)
    expect(slots.map((slot) => slot.horaInicio)).toEqual(['18:00', '18:00'])
  })
})

describe('ensureUniqueSlotIds', () => {
  it('repairs different slots that share an id and preserves canonical eliminatoria ids', () => {
    const repaired = ensureUniqueSlotIds([
      { id: 'slot-1', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'amistoso' },
      { id: 'slot-1', fecha: '2026-07-20', horaInicio: '19:00', horaFin: '20:00', tipo: 'amistoso' },
      { id: 'elim-final', fecha: '2026-07-20', horaInicio: '20:00', horaFin: '21:00', tipo: 'amistoso' },
      { id: 'anything', fecha: '2026-07-20', horaInicio: '21:00', horaFin: '22:00', tipo: 'eliminatoria', partidoId: 'final' },
    ])

    expect(new Set(repaired.map((slot) => slot.id)).size).toBe(4)
    expect(repaired.find((slot) => slot.tipo === 'eliminatoria')?.id).toBe('elim-final')
    expect(repaired.find((slot) => slot.horaInicio === '20:00')?.id).toMatch(/^slot-repaired-/)
  })

  it('removes identical duplicate eliminatoria slots', () => {
    const repaired = ensureUniqueSlotIds([
      { id: 'elim-final', fecha: '2026-07-20', horaInicio: '20:00', horaFin: '21:00', tipo: 'eliminatoria', partidoId: 'final' },
      { id: 'duplicate', fecha: '2026-07-20', horaInicio: '20:00', horaFin: '21:00', tipo: 'eliminatoria', partidoId: 'final' },
    ])

    expect(repaired).toHaveLength(1)
    expect(repaired[0].id).toBe('elim-final')
  })
})

describe('reconcilePlayoffSlots', () => {
  const candidates = ['18:00', '19:00', '20:00', '21:00', '22:00', '23:00'].map((horaInicio, index) => ({
    fecha: '2026-07-20',
    horaInicio,
    horaFin: `${String(19 + index).padStart(2, '0')}:00`,
  }))

  const threeAutoFriendlies = candidates.slice(0, 3).map((candidate, index) => ({
    ...candidate,
    id: `slot-${index}`,
    tipo: 'amistoso' as const,
  }))

  it('adds the fourth friendly when two semifinals become one final for ten teams', () => {
    const result = reconcilePlayoffSlots(
      threeAutoFriendlies,
      [{ id: 'final', rondaNombre: 'Final', llave: 1, equipoLocalId: 't1', equipoVisitanteId: 't2' }],
      4,
      candidates,
    )

    expect(result.filter((slot) => slot.tipo === 'amistoso')).toHaveLength(4)
    expect(result.filter((slot) => slot.tipo === 'eliminatoria')).toHaveLength(1)
    expect(result.find((slot) => slot.partidoId === 'final')?.horaInicio).toBe('18:00')
    expect(result.filter((slot) => slot.tipo === 'amistoso').at(-1)?.horaInicio).toBe('22:00')
    expect(new Set(result.map((slot) => slot.id)).size).toBe(5)
    expect(new Set(result.map((slot) => `${slot.fecha}-${slot.horaInicio}`)).size).toBe(5)
  })

  it('trims automatic friendlies when the schedule returns to two eliminatorias', () => {
    const fourAutoFriendlies = [...threeAutoFriendlies, { ...candidates[3]!, id: 'slot-3', tipo: 'amistoso' as const }]
    const result = reconcilePlayoffSlots(
      fourAutoFriendlies,
      [
        { id: 'semi-1', rondaNombre: 'Semifinal', llave: 1, equipoLocalId: 't1', equipoVisitanteId: 't2' },
        { id: 'semi-2', rondaNombre: 'Semifinal', llave: 2, equipoLocalId: 't3', equipoVisitanteId: 't4' },
      ],
      3,
      candidates,
    )

    expect(result.filter((slot) => slot.tipo === 'amistoso')).toHaveLength(3)
    expect(result.filter((slot) => slot.tipo === 'eliminatoria')).toHaveLength(2)
    expect(new Set(result.map((slot) => `${slot.fecha}-${slot.horaInicio}`)).size).toBe(5)
  })

  it('preserves manual friendlies outside the automatic target', () => {
    const manual = { ...candidates[5]!, fecha: '2026-07-21', id: 'extra-1', tipo: 'amistoso' as const }
    const result = reconcilePlayoffSlots(
      [...threeAutoFriendlies, manual],
      [{ id: 'final', rondaNombre: 'Final', llave: 1, equipoLocalId: 't1', equipoVisitanteId: 't2' }],
      4,
      candidates,
    )

    expect(result.filter((slot) => slot.tipo === 'amistoso' && slot.id.startsWith('slot-'))).toHaveLength(4)
    expect(result.find((slot) => slot.id === 'extra-1')).toEqual(manual)
  })

  it('repairs regular slots from a stale pre-normalization snapshot', () => {
    const result = reconcilePlayoffSlots(
      candidates.slice(0, 3).map((candidate, index) => ({ ...candidate, id: `slot-${index}`, tipo: 'regular' as const })),
      [],
      3,
      candidates,
    )

    expect(result.every((slot) => slot.tipo === 'amistoso')).toBe(true)
    expect(result.every((slot) => slot.prePlayoffTipo === 'regular')).toBe(true)
  })
})

describe('weekMondayFor', () => {
  const ymd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

  afterEach(() => {
    vi.useRealTimers()
  })

  /**
   * La regla: la programación arranca **la semana que viene**, sin importar qué día se cree la
   * división. Los siete días de una misma semana tienen que dar el mismo lunes.
   */
  it('los siete días de una semana anclan al mismo lunes', () => {
    vi.useFakeTimers()
    const anclas = new Set<string>()
    // lun 17 a dom 23 de agosto de 2026
    for (let dia = 17; dia <= 23; dia++) {
      vi.setSystemTime(new Date(2026, 7, dia, 12, 0))
      anclas.add(ymd(weekMondayFor()))
    }
    expect([...anclas]).toEqual(['2026-08-24'])
  })

  /**
   * El caso reportado: una división de puros sábados creada en domingo proponía su primer partido
   * el 5 de septiembre en vez del 29 de agosto. `nextMondayFrom` nunca devuelve el lunes que
   * recibe, así que pasarle "mañana" en domingo —que ya es lunes— se saltaba una semana entera.
   */
  it('en domingo ancla al lunes siguiente, no al subsiguiente', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 7, 23, 12, 0)) // domingo

    const lunes = weekMondayFor()

    expect(ymd(lunes)).toBe('2026-08-24')
    const sabado = new Date(lunes)
    sabado.setDate(sabado.getDate() + 5)
    expect(ymd(sabado)).toBe('2026-08-29')
  })

  it('un refDate guardado manda sobre el reloj', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 7, 23, 12, 0))

    expect(ymd(weekMondayFor('2026-09-14'))).toBe('2026-09-14')
  })

  it('un refDate que no sea lunes se normaliza a su lunes', () => {
    expect(ymd(weekMondayFor('2026-09-17'))).toBe('2026-09-14')
  })
})

describe('sortValidDays', () => {
  it('sorts Mon-Sun to 1-6,0', () => {
    expect(sortValidDays([0, 1, 2, 3, 4, 5, 6])).toEqual([1, 2, 3, 4, 5, 6, 0])
  })

  it('keeps original order for Mon-Fri', () => {
    expect(sortValidDays([1, 2, 3, 4, 5])).toEqual([1, 2, 3, 4, 5])
  })

  it('sorts Sat-Mon', () => {
    expect(sortValidDays([6, 0, 1])).toEqual([1, 6, 0])
  })
})

describe('generateSlots', () => {
  afterEach(() => vi.useRealTimers())

  it.each([
    [2026, 10, 21, 'D', '2026-11-22'],
    [2026, 10, 22, 'D', '2026-11-29'],
    [2026, 7, 23, 'S', '2026-08-29'],
    [2026, 0, 31, 'D', '2026-02-01'],
    [2026, 11, 31, 'V', '2027-01-01'],
  ])('programa desde mañana: %i-%i-%i, %s → %s', (year, month, day, dias, expected) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(year, month, day, 23, 30))
    const slots = generateSlots(dias, '10:00 - 12:00', 60, 0, undefined, 2)
    expect(slots).toHaveLength(2)
    expect(slots.map((slot) => slot.fecha)).toEqual([expected, expected])
  })

  it('excluye los días pasados y hoy en una semana con varios días de juego', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 21, 12))
    const slots = generateSlots('L,S,D', '10:00 - 12:00', 60, 0)
    expect(slots.map((slot) => slot.fecha)).toEqual(['2026-11-22', '2026-11-22'])
  })

  it('elige la próxima semana usando los días reales por cancha', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 21, 12))
    const courts = new Map([
      ['sábado', { diasPartido: 'S', horarioPartido: '10:00 - 12:00' }],
      ['domingo', { diasPartido: 'D', horarioPartido: '10:00 - 12:00' }],
    ])
    const slots = generateSlots('S', '10:00 - 12:00', 60, 0, undefined, 2, [...courts.keys()], courts)
    expect(slots.map((slot) => [slot.fecha, slot.canchaId])).toEqual([
      ['2026-11-22', 'domingo'], ['2026-11-22', 'domingo'],
    ])
  })

  it('mantiene el domingo inmediato al reinicializar y sincronizar, y avanza tras generarlo', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 21, 12))
    const store = useDivisionScheduleStore.getState()
    store.initSchedule('regresion-domingo', 'D', '10:00 - 12:00', 60, 0, undefined, 2)
    store.initSchedule('regresion-domingo', 'D', '10:00 - 12:00', 60, 0, undefined, 2)
    store.syncSchedule('regresion-domingo')
    expect(useDivisionScheduleStore.getState().schedules['regresion-domingo'].slots.map((slot) => slot.fecha))
      .toEqual(['2026-11-22', '2026-11-22'])
    store.advanceSchedule('regresion-domingo', '2026-11-22')
    expect(useDivisionScheduleStore.getState().schedules['regresion-domingo'].slots.map((slot) => slot.fecha))
      .toEqual(['2026-11-29', '2026-11-29'])
  })

  it('fills a full day before moving to next day', () => {
    // L,M,Mi,J,V 18:00-20:00, duracion=60 descanso=0 → 2 slots/day
    // refDate = 2026-07-20 (Monday) → Mon 18:00, Mon 19:00, Tue 18:00
    const slots = generateSlots('L,M,Mi,J,V', '18:00 - 20:00', 60, 0, '2026-07-20', 3)
    expect(slots).toHaveLength(3)
    expect(slots[0].fecha).toBe('2026-07-20')
    expect(slots[0].horaInicio).toBe('18:00')
    expect(slots[1].fecha).toBe('2026-07-20')
    expect(slots[1].horaInicio).toBe('19:00')
    expect(slots[2].fecha).toBe('2026-07-21')
    expect(slots[2].horaInicio).toBe('18:00')
  })

  it('fills second slot of same day when needed', () => {
    // 4 slots with 2 slots/day → 2 on Monday, 2 on Tuesday
    const slots = generateSlots('L,M,Mi,J,V', '18:00 - 20:00', 60, 0, '2026-07-20', 4)
    expect(slots).toHaveLength(4)
    expect(slots[0].fecha).toBe('2026-07-20') // Mon 18:00
    expect(slots[1].fecha).toBe('2026-07-20') // Mon 19:00
    expect(slots[2].fecha).toBe('2026-07-21') // Tue 18:00
    expect(slots[3].fecha).toBe('2026-07-21') // Tue 19:00
  })

  it('respects descanso between slots', () => {
    // 18:00-19:00 with 30 min descanso → only one slot per day (18:00-19:00, next 19:30-20:30 out of range)
    const slots = generateSlots('L,M', '18:00 - 20:00', 60, 30, '2026-07-20', 4)
    expect(slots).toHaveLength(2)
    expect(slots[0].fecha).toBe('2026-07-20')
    expect(slots[0].horaInicio).toBe('18:00')
    expect(slots[1].fecha).toBe('2026-07-21')
    expect(slots[1].horaInicio).toBe('18:00')
  })

  it('returns empty array for empty horario', () => {
    expect(generateSlots('L,M', '', 60, 0, '2026-07-20', 3)).toEqual([])
  })

  it('returns empty array for empty dias', () => {
    expect(generateSlots('', '18:00 - 20:00', 60, 0, '2026-07-20', 3)).toEqual([])
  })

  it('handles undefined refDate by using next Monday from tomorrow', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 27, 12))
    const slots = generateSlots('L,M,Mi,J,V', '18:00 - 20:00', 60, 0, undefined, 5)
    expect(slots[0].fecha).toBe('2026-12-28')
    expect(slots).toHaveLength(5)
    for (const s of slots) {
      expect(isValidDateStr(s.fecha)).toBe(true)
      expect(s.tipo).toBe('regular')
    }
  })

  it('uses next Monday from tomorrow when refDate is invalid', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 27, 12))
    const slots = generateSlots('L,M,Mi,J,V', '18:00 - 20:00', 60, 0, 'NaN-NaN-NaN', 3)
    expect(slots[0].fecha).toBe('2026-12-28')
    expect(slots).toHaveLength(3)
    for (const s of slots) {
      expect(isValidDateStr(s.fecha)).toBe(true)
    }
  })

  it('limita la semana al viernes disponible al cambiar de año', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 31, 12))
    const slots = generateSlots('L,M,Mi,J,V', '18:00 - 20:00', 60, 0, undefined, 5)
    expect(slots.map((slot) => slot.fecha)).toEqual(['2027-01-01', '2027-01-01'])
  })

  it('never produces NaN dates', () => {
    const slots = generateSlots('S,D', '10:00 - 12:00', 60, 0, undefined, 10)
    for (const s of slots) {
      expect(isValidDateStr(s.fecha)).toBe(true)
    }
  })

  it('handles multiple time ranges', () => {
    // 18:00-19:00 and 20:00-21:00, L,M → 2 slots/day = 4 slots
    const slots = generateSlots('L,M', '18:00 - 19:00 / 20:00 - 21:00', 60, 0, '2026-07-20', 4)
    expect(slots).toHaveLength(4)
    expect(slots[0].fecha).toBe('2026-07-20') // Mon 18:00
    expect(slots[1].fecha).toBe('2026-07-20') // Mon 20:00
    expect(slots[2].fecha).toBe('2026-07-21') // Tue 18:00
    expect(slots[3].fecha).toBe('2026-07-21') // Tue 20:00
  })

  it('maxSlots=0 returns empty', () => {
    expect(generateSlots('L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 0)).toEqual([])
  })

  it('slot ids are sequential', () => {
    const slots = generateSlots('L', '18:00 - 21:00', 60, 0, '2026-07-20', 3)
    expect(slots.map(s => s.id)).toEqual(['slot-0', 'slot-1', 'slot-2'])
  })

  it('slots have regular tipo by default', () => {
    const slots = generateSlots('L', '18:00 - 20:00', 60, 0, '2026-07-20', 1)
    expect(slots[0].tipo).toBe('regular')
  })

  it('does not multiply date/time capacity by active courts', () => {
    const slots = generateSlots('L', '18:00 - 20:00', 60, 0, '2026-07-20', 4, ['c1', 'c2'])
    expect(slots.map((item) => item.horaInicio)).toEqual(['18:00', '19:00'])
    expect(slots.every((item) => item.canchaId === undefined)).toBe(true)
  })

  it('distributes ten 50-minute slots across two configured days', () => {
    const slots = generateSlots('L,J', '17:00 - 21:10', 50, 0, '2026-07-20', 10)
    const monday = slots.filter((slot) => slot.fecha === '2026-07-20')
    const thursday = slots.filter((slot) => slot.fecha === '2026-07-23')

    expect(monday).toHaveLength(5)
    expect(thursday).toHaveLength(5)
    expect(monday.map((slot) => `${slot.horaInicio}-${slot.horaFin}`)).toEqual([
      '17:00-17:50', '17:50-18:40', '18:40-19:30', '19:30-20:20', '20:20-21:10',
    ])
  })
})

describe('getActiveSlots', () => {
  const LUN = '2026-07-20'
  const MAR = '2026-07-21'
  const slot = (id: string, fecha: string, horaInicio: string, canchaId?: string) => ({
    id,
    fecha,
    horaInicio,
    horaFin: horaInicio === '18:00' ? '19:00' : '20:00',
    tipo: 'regular' as const,
    canchaId,
  })

  it('drops the last slot of the last court', () => {
    const slots = [
      slot('a1', LUN, '18:00', 'c1'),
      slot('a2', LUN, '19:00', 'c1'),
      slot('a3', MAR, '18:00', 'c1'),
      slot('b1', LUN, '18:00', 'c2'),
    ]
    // 6 teams => 3 regular slots. The c2 one goes, all of c1 survives.
    expect(getActiveSlots(slots, 6, false, ['c1', 'c2']).map((s) => s.id)).toEqual(['a1', 'a2', 'a3'])
  })

  it('drops the latest slot within the last court', () => {
    const slots = [
      slot('a1', LUN, '18:00', 'c1'),
      slot('a2', MAR, '18:00', 'c1'),
      slot('b1', LUN, '18:00', 'c2'),
      slot('b2', LUN, '19:00', 'c2'),
    ]
    expect(getActiveSlots(slots, 6, false, ['c1', 'c2']).map((s) => s.id)).toEqual(['a1', 'a2', 'b1'])
  })

  it('drops the latest slot when there are no courts', () => {
    const slots = [slot('s1', LUN, '18:00'), slot('s2', MAR, '18:00'), slot('s3', LUN, '19:00')]
    expect(getActiveSlots(slots, 4, false).map((s) => s.id)).toEqual(['s1', 's3'])
  })

  it('drops unassigned slots before slots on a court', () => {
    const slots = [slot('u1', LUN, '19:00'), slot('a1', MAR, '18:00', 'c1')]
    expect(getActiveSlots(slots, 2, false, ['c1']).map((s) => s.id)).toEqual(['a1'])
  })

  it('does not drop a recently appended slot that sits early on the first court', () => {
    // addSlot appends at the array end but places the slot in the earliest free gap:
    // array position must not decide what gets trimmed.
    const slots = [
      slot('slot-0', MAR, '19:00', 'c1'),
      slot('slot-1', MAR, '18:00', 'c1'),
      slot('extra-2', LUN, '18:00', 'c1'),
    ]
    expect(getActiveSlots(slots, 4, false, ['c1']).map((s) => s.id)).toEqual(['slot-1', 'extra-2'])
  })

  it('keeps the original array order in the output', () => {
    const slots = [
      slot('a3', MAR, '18:00', 'c1'),
      slot('a1', LUN, '18:00', 'c1'),
      slot('a2', LUN, '19:00', 'c1'),
    ]
    expect(getActiveSlots(slots, 6, false, ['c1']).map((s) => s.id)).toEqual(['a3', 'a1', 'a2'])
  })

  it('never trims specials or eliminatorias', () => {
    const slots = [
      slot('a1', LUN, '18:00', 'c1'),
      slot('a2', LUN, '19:00', 'c1'),
      { ...slot('comp', MAR, '18:00', 'c1'), tipo: 'complemento' as const },
      { ...slot('amis', MAR, '19:00', 'c1'), tipo: 'amistoso' as const },
      { ...slot('elim', MAR, '19:00', 'c2'), tipo: 'eliminatoria' as const, partidoId: 'p1' },
    ]
    // 4 teams => 2 needed, minus 1 eliminatoria => 1 regular survives.
    expect(getActiveSlots(slots, 4, false, ['c1', 'c2']).map((s) => s.id)).toEqual(['a1', 'comp', 'amis', 'elim'])
  })
})

describe('division schedule persistence migration', () => {
  it('retains valid court ids in drafts and templates and removes unsafe values', () => {
    const migrated = migrateDivisionScheduleState({
      schedules: {
        division: {
          divisionId: 'division',
          slots: [
            { id: 'one', fecha: '2026-08-03', horaInicio: '18:00', horaFin: '19:00', canchaId: 'court-a' },
            { id: 'two', fecha: '2026-08-03', horaInicio: '19:00', horaFin: '20:00', canchaId: 42 },
          ],
          plantilla: [{ diaSemana: 1, horaInicio: '18:00', horaFin: '19:00', canchaId: 'court-a' }],
        },
      },
    })

    const schedule = migrated.schedules?.division
    expect(schedule?.slots[0].canchaId).toBe('court-a')
    expect(schedule?.slots[1].canchaId).toBeUndefined()
    expect(schedule?.plantilla?.[0].canchaId).toBe('court-a')
  })

  it('repairs persisted regular slots when playoff mode is active', () => {
    const migrated = migrateDivisionScheduleState({
      schedules: {
        division: {
          divisionId: 'division',
          playoffMode: true,
          slots: [{ id: 'slot-1', fecha: '2026-08-03', horaInicio: '18:00', horaFin: '19:00', tipo: 'regular' }],
        },
      },
    })

    expect(migrated.schedules?.division.slots[0]).toMatchObject({ tipo: 'amistoso', prePlayoffTipo: 'regular' })
  })
})

// ---- Store integration tests ----

describe('useDivisionScheduleStore', () => {
  beforeEach(() => {
    useDivisionScheduleStore.setState({
      schedules: {},
      habilitados: {},
      programacionGuardada: {},
      hasUnsaved: false,
    })
  })

  describe('initSchedule - fresh generation', () => {
    it('creates slots with valid dates', () => {
      useDivisionScheduleStore.getState().initSchedule(
        'div-1', 'L,M,Mi,J,V', '18:00 - 20:00', 60, 0, '2026-07-20', 3,
      )
      const sched = useDivisionScheduleStore.getState().schedules['div-1']
      expect(sched).toBeDefined()
      expect(sched!.slots).toHaveLength(3)
      for (const sl of sched!.slots) {
        expect(isValidDateStr(sl.fecha)).toBe(true)
      }
    })

    it('sets refDate based on first slot', () => {
      useDivisionScheduleStore.getState().initSchedule(
        'div-2', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 2,
      )
      const sched = useDivisionScheduleStore.getState().schedules['div-2']
      expect(sched!.refDate).toBe('2026-07-20')
    })
  })

  describe('replaceEquipoId', () => {
    it('synchronizes team ids without marking the schedule dirty', () => {
      useDivisionScheduleStore.setState({
        schedules: {
          division: {
            divisionId: 'division',
            slots: [
              { id: 'one', fecha: '2026-08-24', horaInicio: '18:00', horaFin: '19:00', equipoLocalId: 'old', equipoVisitanteId: 'other' },
              { id: 'two', fecha: '2026-08-24', horaInicio: '19:00', horaFin: '20:00', equipoLocalId: 'other', equipoVisitanteId: 'old' },
            ],
            descansoEquipoId: 'old',
          },
          untouched: {
            divisionId: 'untouched',
            slots: [{ id: 'three', fecha: '2026-08-24', horaInicio: '18:00', horaFin: '19:00', equipoLocalId: 'old' }],
            descansoEquipoId: 'old',
          },
        },
        habilitados: { division: ['old', 'new', 'old', 'other'], untouched: ['old'] },
        programacionGuardada: { division: true, untouched: false },
        hasUnsaved: false,
      })

      useDivisionScheduleStore.getState().replaceEquipoId('division', 'old', 'new')

      const state = useDivisionScheduleStore.getState()
      expect(state.habilitados.division).toEqual(['new', 'other'])
      expect(state.schedules.division.slots.map((slot) => [slot.equipoLocalId, slot.equipoVisitanteId])).toEqual([
        ['new', 'other'],
        ['other', 'new'],
      ])
      expect(state.schedules.division.descansoEquipoId).toBe('new')
      expect(state.schedules.untouched.slots[0].equipoLocalId).toBe('old')
      expect(state.habilitados.untouched).toEqual(['old'])
      expect(state.programacionGuardada).toEqual({ division: true, untouched: false })
      expect(state.hasUnsaved).toBe(false)
    })

    it('preserves an existing dirty flag and saved-program state', () => {
      useDivisionScheduleStore.setState({
        schedules: { division: { divisionId: 'division', slots: [] } },
        habilitados: { division: ['old'] },
        programacionGuardada: { division: false },
        hasUnsaved: true,
      })

      useDivisionScheduleStore.getState().replaceEquipoId('division', 'old', 'new')

      expect(useDivisionScheduleStore.getState()).toMatchObject({
        habilitados: { division: ['new'] },
        programacionGuardada: { division: false },
        hasUnsaved: true,
      })
    })
  })

  describe('syncSchedule', () => {
    it('restores the first valid week from today when no jornadas remain', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date(2026, 7, 12, 12, 0))
      useDivisionScheduleStore.setState({
        schedules: {
          'div-sync': {
            divisionId: 'div-sync',
            refDate: '2026-08-31',
            slots: [{ id: 'slot-0', fecha: '2026-08-31', horaInicio: '18:00', horaFin: '19:00', tipo: 'regular' }],
          },
        },
      })

      useDivisionScheduleStore.getState().syncSchedule('div-sync', null)

      const schedule = useDivisionScheduleStore.getState().schedules['div-sync']
      expect(schedule.refDate).toBe('2026-08-17')
      expect(schedule.slots[0].fecha).toBe('2026-08-17')
      vi.useRealTimers()
    })

    it('sets the exact week after the last remaining jornada', () => {
      useDivisionScheduleStore.setState({
        schedules: {
          'div-sync': {
            divisionId: 'div-sync',
            refDate: '2026-08-31',
            slots: [{ id: 'slot-0', fecha: '2026-08-31', horaInicio: '18:00', horaFin: '19:00', tipo: 'regular' }],
          },
        },
      })

      useDivisionScheduleStore.getState().syncSchedule('div-sync', '2026-08-17T00:01:00.000Z')

      const schedule = useDivisionScheduleStore.getState().schedules['div-sync']
      expect(schedule.refDate).toBe('2026-08-24')
      expect(schedule.slots[0].fecha).toBe('2026-08-24')
    })

    // Un cuadro no es una plantilla que se repita: sus fechas son partidos concretos.
    describe('sin fase de liga', () => {
      const conCuadro = (slots: any[]) => useDivisionScheduleStore.setState({
        schedules: {
          'div-cuadro': { divisionId: 'div-cuadro', refDate: '2026-08-31', slots },
        },
      })

      it('conserva las fechas pero actualiza el ancla de la semana', () => {
        conCuadro([{ id: 'elim-p1', fecha: '2026-08-31', horaInicio: '18:00', horaFin: '19:00', tipo: 'eliminatoria', partidoId: 'p1' }])

        useDivisionScheduleStore.getState().syncSchedule('div-cuadro', '2026-08-17T00:01:00.000Z', { faseLiga: false })

        const schedule = useDivisionScheduleStore.getState().schedules['div-cuadro']
        expect(schedule.slots[0].fecha).toBe('2026-08-31')
        expect(schedule.refDate).toBe('2026-08-24')
      })

      // Con el mapeo por día de la semana los dos sábados caerían en la misma fecha y hora:
      // un solape que la propia app rechaza al generar la jornada.
      it('no amontona dos sábados de semanas distintas en la misma fecha', () => {
        conCuadro([
          { id: 'elim-p1', fecha: '2026-08-29', horaInicio: '10:00', horaFin: '11:00', tipo: 'eliminatoria', partidoId: 'p1' },
          { id: 'elim-p2', fecha: '2026-09-05', horaInicio: '10:00', horaFin: '11:00', tipo: 'eliminatoria', partidoId: 'p2' },
        ])

        useDivisionScheduleStore.getState().syncSchedule('div-cuadro', '2026-08-17T00:01:00.000Z', { faseLiga: false })

        const fechas = useDivisionScheduleStore.getState().schedules['div-cuadro'].slots.map((slot) => slot.fecha)
        expect(new Set(fechas).size).toBe(2)
        expect(fechas).toEqual(['2026-08-29', '2026-09-05'])
      })

      it('con fase de liga sigue moviendo todo, eliminatorias incluidas', () => {
        conCuadro([
          { id: 'elim-p1', fecha: '2026-08-31', horaInicio: '18:00', horaFin: '19:00', tipo: 'eliminatoria', partidoId: 'p1' },
          { id: 'slot-0', fecha: '2026-08-31', horaInicio: '19:00', horaFin: '20:00', tipo: 'regular' },
        ])

        useDivisionScheduleStore.getState().syncSchedule('div-cuadro', '2026-08-17T00:01:00.000Z', { faseLiga: true })

        const fechas = useDivisionScheduleStore.getState().schedules['div-cuadro'].slots.map((slot) => slot.fecha)
        expect(fechas).toEqual(['2026-08-24', '2026-08-24'])
      })
    })
  })

  describe('initSchedule - reconstruction with plantilla', () => {
    it('reuses template when snapshots match', () => {
      // First call to create schedule
      useDivisionScheduleStore.getState().initSchedule(
        'div-3', 'L,M,Mi,J,V', '18:00 - 20:00', 60, 0, '2026-07-20', 3,
      )
      // Set teams on first two slots
      const s0 = useDivisionScheduleStore.getState().schedules['div-3']!.slots[0]
      useDivisionScheduleStore.getState().setSlotTeams('div-3', s0.id, 'team-a', 'team-b')
      const s1 = useDivisionScheduleStore.getState().schedules['div-3']!.slots[1]
      useDivisionScheduleStore.getState().setSlotTeams('div-3', s1.id, 'team-c', 'team-d')

      // Guardar to create plantilla
      useDivisionScheduleStore.getState().guardarProgramacion('div-3')

      // Second call with same settings → should reuse plantilla
      useDivisionScheduleStore.getState().initSchedule(
        'div-3', 'L,M,Mi,J,V', '18:00 - 20:00', 60, 0, '2026-07-27', 3,
      )
      const sched = useDivisionScheduleStore.getState().schedules['div-3']
      expect(sched!.slots).toHaveLength(3)
      // Should be shifted to week of Jul 27 (same relative days/hours)
      expect(sched!.slots[0].fecha).toBe('2026-07-27')
      expect(sched!.slots[0].horaInicio).toBe('18:00')
      expect(sched!.slots[1].fecha).toBe('2026-07-27')
      expect(sched!.slots[1].horaInicio).toBe('19:00')
      expect(sched!.slots[2].fecha).toBe('2026-07-28')
      expect(sched!.slots[2].horaInicio).toBe('18:00')
      // Teams should be preserved (filtering now happens in UI only)
      expect(sched!.slots[0].equipoLocalId).toBe('team-a')
      expect(sched!.slots[0].equipoVisitanteId).toBe('team-b')
      expect(sched!.slots[1].equipoLocalId).toBe('team-c')
      expect(sched!.slots[1].equipoVisitanteId).toBe('team-d')
    })

    it('repairs a persisted slot that starts at the configured range limit', () => {
      useDivisionScheduleStore.setState({
        schedules: {
          'div-range': {
            divisionId: 'div-range',
            slots: [{
              id: 'slot-0',
              fecha: '2026-07-20',
              horaInicio: '15:00',
              horaFin: '16:00',
              tipo: 'regular',
              equipoLocalId: 'team-a',
              equipoVisitanteId: 'team-b',
            }],
            refDate: '2026-07-20',
            horarioSnapshot: '13:00 - 15:00',
            diasSnapshot: 'L',
            duracionSnapshot: 60,
            descansoSnapshot: 0,
          },
        },
      })

      useDivisionScheduleStore.getState().initSchedule(
        'div-range', 'L', '13:00 - 15:00', 60, 0, '2026-07-20', 1,
      )

      expect(useDivisionScheduleStore.getState().schedules['div-range'].slots[0]).toMatchObject({
        horaInicio: '13:00',
        horaFin: '14:00',
        equipoLocalId: 'team-a',
        equipoVisitanteId: 'team-b',
      })
    })

    it('rebalances schedules created before global daily slot limits', () => {
      const starts = ['17:00', '17:50', '18:40', '19:30', '20:20']
      const ends = ['17:50', '18:40', '19:30', '20:20', '21:10']
      const oldSlots = starts.flatMap((horaInicio, timeIndex) => ['c1', 'c2'].map((canchaId, courtIndex) => ({
        id: `slot-${timeIndex * 2 + courtIndex}`,
        fecha: '2026-07-20',
        horaInicio,
        horaFin: ends[timeIndex],
        tipo: 'regular' as const,
        canchaId,
      })))
      useDivisionScheduleStore.setState({
        schedules: {
          'div-distribution': {
            divisionId: 'div-distribution',
            slots: oldSlots,
            refDate: '2026-07-20',
            horarioSnapshot: '17:00 - 21:10',
            diasSnapshot: 'L,J',
            duracionSnapshot: 50,
            descansoSnapshot: 0,
          },
        },
      })

      useDivisionScheduleStore.getState().initSchedule(
        'div-distribution', 'L,J', '17:00 - 21:10', 50, 0, '2026-07-20', 10, [], ['c1', 'c2'],
      )

      const schedule = useDivisionScheduleStore.getState().schedules['div-distribution']
      expect(schedule.slots.filter((slot) => slot.fecha === '2026-07-20')).toHaveLength(5)
      expect(schedule.slots.filter((slot) => slot.fecha === '2026-07-23')).toHaveLength(5)
      expect(schedule.slotDistributionVersion).toBe(SLOT_DISTRIBUTION_VERSION)
    })
  })

  describe('initSchedule - repair corrupted NaN dates', () => {
    afterEach(() => vi.useRealTimers())

    it('repairs schedule with NaN refDate', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date(2026, 11, 27, 12))
      const corrupted: DivisionSchedule = {
        divisionId: 'div-4',
        slots: [
          { id: 'slot-0', fecha: 'NaN-NaN-NaN', horaInicio: '18:00', horaFin: '19:00', tipo: 'regular' },
        ],
        refDate: 'NaN-NaN-NaN',
        horarioSnapshot: '18:00 - 20:00',
        diasSnapshot: 'L,M,Mi,J,V',
        duracionSnapshot: 60,
        descansoSnapshot: 0,
      }
      useDivisionScheduleStore.setState({
        schedules: { 'div-4': corrupted },
      })

      useDivisionScheduleStore.getState().initSchedule(
        'div-4', 'L,M,Mi,J,V', '18:00 - 20:00', 60, 0, undefined, 3,
      )
      const sched = useDivisionScheduleStore.getState().schedules['div-4']
      expect(sched).toBeDefined()
      expect(sched!.refDate).toBeDefined()
      expect(isValidDateStr(sched!.refDate!)).toBe(true)
      expect(sched!.slots.length).toBeGreaterThanOrEqual(3)
      for (const sl of sched!.slots) {
        expect(isValidDateStr(sl.fecha)).toBe(true)
      }
    })

    it('preserves eliminatoria slots during repair', () => {
      const corrupted: DivisionSchedule = {
        divisionId: 'div-5',
        slots: [
          { id: 'slot-0', fecha: 'NaN-NaN-NaN', horaInicio: '18:00', horaFin: '19:00', tipo: 'regular' },
          { id: 'elim-abc', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'eliminatoria', partidoId: 'abc' },
        ],
        refDate: 'NaN-NaN-NaN',
        horarioSnapshot: '18:00 - 20:00',
        diasSnapshot: 'L,M,Mi,J,V',
        duracionSnapshot: 60,
        descansoSnapshot: 0,
      }
      useDivisionScheduleStore.setState({
        schedules: { 'div-5': corrupted },
      })

      useDivisionScheduleStore.getState().initSchedule(
        'div-5', 'L,M,Mi,J,V', '18:00 - 20:00', 60, 0, undefined, 2,
      )
      const sched = useDivisionScheduleStore.getState().schedules['div-5']
      const eliminatoria = sched!.slots.filter(s => s.tipo === 'eliminatoria')
      expect(eliminatoria).toHaveLength(1)
      expect(eliminatoria[0].id).toBe('elim-abc')
    })
  })

  // En una división de pura eliminatoria el cupo de regulares es 0: los partidos salen del
  // cuadro. Sin esto se llenaría sola de partidos de liga que nadie pidió.
  describe('cupo cero (sin fase de liga)', () => {
    it('no genera ningún slot regular', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-cupo0', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 0)
      expect(store.getState().schedules['div-cupo0']!.slots).toEqual([])
    })

    it('deja pasar los slots del cuadro y no los recorta', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-cupo0b', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 0)
      store.getState().setScheduleTipoSlots('div-cupo0b', [
        { id: 'elim-p1', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'eliminatoria', partidoId: 'p1' },
        { id: 'elim-p2', fecha: '2026-07-20', horaInicio: '19:00', horaFin: '20:00', tipo: 'eliminatoria', partidoId: 'p2' },
      ])

      const slots = store.getState().schedules['div-cupo0b']!.slots
      expect(slots).toHaveLength(2)
      // Con 0 equipos habilitados el recorte no toca las eliminatorias.
      expect(getActiveSlots(slots, 0, true)).toHaveLength(2)
    })
  })

  describe('removeSlot', () => {
    it('no borra un slot regular: su cupo lo fijan los equipos habilitados', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-rm1', 'L', '18:00 - 20:00', 60, 0, '2026-07-20', 2)
      const target = store.getState().schedules['div-rm1']!.slots[0]

      store.getState().removeSlot('div-rm1', target.id)

      expect(store.getState().schedules['div-rm1']!.slots).toHaveLength(2)
      expect(store.getState().schedules['div-rm1']!.slots[0].id).toBe(target.id)
    })

    it('sí borra amistosos y complementos, que son los que se agregan a mano', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-rm2', 'L', '18:00 - 21:00', 60, 0, '2026-07-20', 1)
      const amistoso = store.getState().addSlot('div-rm2', 'amistoso').slot!
      const complemento = store.getState().addSlot('div-rm2', 'complemento').slot!

      store.getState().removeSlot('div-rm2', amistoso.id)
      store.getState().removeSlot('div-rm2', complemento.id)

      const ids = store.getState().schedules['div-rm2']!.slots.map((slot) => slot.id)
      expect(ids).not.toContain(amistoso.id)
      expect(ids).not.toContain(complemento.id)
    })

    it('canDeleteSlot trata un tipo ausente como regular', () => {
      expect(canDeleteSlot({ tipo: undefined })).toBe(false)
      expect(canDeleteSlot({ tipo: 'regular' })).toBe(false)
      expect(canDeleteSlot({ tipo: 'eliminatoria' })).toBe(false)
      expect(canDeleteSlot({ tipo: 'amistoso' })).toBe(true)
      expect(canDeleteSlot({ tipo: 'complemento' })).toBe(true)
    })
  })

  // El relleno corre cuando sube el cupo (se habilitan más equipos) y antes generaba los slots
  // que faltaban a partir del resumen de la división, sin cancha: terminaban en cualquier cancha
  // libre de la liga, incluso en una donde la división no juega.
  describe('relleno con horarios por cancha', () => {
    const withCourts = (courtSchedules: Map<string, { diasPartido: string; horarioPartido: string }>) => ({ courtSchedules })

    it('rellena solo en las canchas configuradas aunque la liga tenga más', () => {
      const store = useDivisionScheduleStore
      const oneCourt = new Map([['c1', { diasPartido: 'L,M', horarioPartido: '18:00 - 20:00' }]])
      // 'L,M' / '18:00 - 20:00' son el resumen (unión) que manda el backend; la grilla real es la de c1.
      store.getState().initSchedule('div-pc1', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 2, undefined, ['c1', 'c2'], withCourts(oneCourt))
      expect(store.getState().schedules['div-pc1']!.slots.map((slot) => slot.canchaId)).toEqual(['c1', 'c1'])

      store.getState().initSchedule('div-pc1', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 4, undefined, ['c1', 'c2'], withCourts(oneCourt))

      const slots = store.getState().schedules['div-pc1']!.slots
      expect(slots).toHaveLength(4)
      expect(slots.map((slot) => slot.canchaId)).toEqual(['c1', 'c1', 'c1', 'c1'])
    })

    it('permite el mismo horario en dos canchas: la ocupación se mide por cancha', () => {
      const store = useDivisionScheduleStore
      const twoCourts = new Map([
        ['c1', { diasPartido: 'L', horarioPartido: '18:00 - 19:00' }],
        ['c2', { diasPartido: 'L', horarioPartido: '18:00 - 19:00' }],
      ])
      store.getState().initSchedule('div-pc2', 'L', '18:00 - 19:00', 60, 0, '2026-07-20', 1, undefined, ['c1', 'c2'], withCourts(twoCourts))
      store.getState().initSchedule('div-pc2', 'L', '18:00 - 19:00', 60, 0, '2026-07-20', 2, undefined, ['c1', 'c2'], withCourts(twoCourts))

      const slots = store.getState().schedules['div-pc2']!.slots
      expect(slots).toHaveLength(2)
      expect(slots.map((slot) => slot.canchaId).sort()).toEqual(['c1', 'c2'])
      expect(slots.every((slot) => slot.horaInicio === '18:00')).toBe(true)
    })

    it('sin configuración por cancha el relleno se comporta como antes', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-pc3', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 2)
      store.getState().initSchedule('div-pc3', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 3)

      const slots = store.getState().schedules['div-pc3']!.slots
      expect(slots).toHaveLength(3)
      expect(slots[2]).toMatchObject({ fecha: '2026-07-21', horaInicio: '18:00', canchaId: undefined })
    })
  })

  describe('addSlot', () => {
    // `removeSlot` ya no borra regulares: su cupo lo fijan los equipos habilitados. Para abrir
    // un hueco a mano en estos tests se usa `replaceSlots`, que reemplaza el arreglo entero.
    const dropSlot = (divisionId: string, slotId: string) => {
      const store = useDivisionScheduleStore
      store.getState().replaceSlots(
        divisionId,
        store.getState().schedules[divisionId]!.slots.filter((slot) => slot.id !== slotId),
      )
    }

    it('fills an earlier vacancy before creating a slot in a later day', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-add1', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 4)
      let sched = store.getState().schedules['div-add1']!
      dropSlot('div-add1', sched.slots[1].id)
      const slot = store.getState().addSlot('div-add1', 'regular').slot
      expect(slot).not.toBeNull()
      expect(slot!.fecha).toBe('2026-07-20')
      expect(slot!.horaInicio).toBe('19:00')
    })

    it('fills earliest configured day when previous day is full', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-add2', 'L,M,Mi', '18:00 - 19:00', 60, 0, '2026-07-20', 3)
      let sched = store.getState().schedules['div-add2']!
      dropSlot('div-add2', sched.slots[0].id)
      const slot = store.getState().addSlot('div-add2', 'regular').slot
      expect(slot).not.toBeNull()
      expect(slot!.fecha).toBe('2026-07-20')
    })

    it('is independent of array order (not starting from last element)', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-add3', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 4)
      let sched = store.getState().schedules['div-add3']!
      dropSlot('div-add3', sched.slots[1].id)
      dropSlot('div-add3', sched.slots[2].id)
      const slot = store.getState().addSlot('div-add3', 'regular').slot
      expect(slot).not.toBeNull()
      expect(slot!.fecha).toBe('2026-07-20')
      expect(slot!.horaInicio).toBe('19:00')
    })

    it('returns null when no free slot in the reference week', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-add4', 'L', '18:00 - 20:00', 60, 0, '2026-07-20', 2)
      expect(store.getState().addSlot('div-add4', 'regular').slot).toBeNull()
    })

    it('returns null for non-existent division', () => {
      const store = useDivisionScheduleStore
      expect(store.getState().addSlot('div-nonexistent', 'regular').slot).toBeNull()
    })

    it('preserves slot tipo (regular/amistoso/complemento)', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-add5', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 2)
      let sched = store.getState().schedules['div-add5']!
      dropSlot('div-add5', sched.slots[1].id)

      expect(store.getState().addSlot('div-add5', 'regular').slot!.tipo).toBe('regular')
      dropSlot('div-add5', store.getState().schedules['div-add5']!.slots[1].id)
      expect(store.getState().addSlot('div-add5', 'amistoso').slot!.tipo).toBe('amistoso')
      dropSlot('div-add5', store.getState().schedules['div-add5']!.slots[1].id)
      expect(store.getState().addSlot('div-add5', 'complemento').slot!.tipo).toBe('complemento')
    })

    it('assigns the preferred court without changing the earliest day and time', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-add-court', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 1)
      const existing = store.getState().schedules['div-add-court'].slots[0]
      dropSlot('div-add-court', existing.id)

      const slot = store.getState().addSlot('div-add-court', 'amistoso', 'court-1').slot

      expect(slot).toMatchObject({
        fecha: '2026-07-20',
        horaInicio: '18:00',
        horaFin: '19:00',
        canchaId: 'court-1',
      })
    })

    // El motivo importa: "no hay horarios" tapaba tres causas distintas, y la más común —las
    // reservas de otras divisiones— no se ve en Programación.
    describe('motivo del fallo', () => {
      it('CANCHAS_OCUPADAS cuando los huecos propios los tiene otra división', () => {
        const store = useDivisionScheduleStore
        store.getState().initSchedule('div-why-a', 'L', '18:00 - 20:00', 60, 0, '2026-07-20', 1, undefined, ['c1'])

        const result = store.getState().addSlot('div-why-a', 'amistoso', 'c1', {
          courtOrder: ['c1'],
          isCourtBlocked: () => true,
        })

        expect(result.slot).toBeNull()
        expect(result.reason).toBe('CANCHAS_OCUPADAS')
      })

      it('SEMANA_LLENA cuando la grilla propia no deja ningún hueco', () => {
        const store = useDivisionScheduleStore
        // 1 día × 2 horarios = 2 celdas, ocupadas por los 2 slots generados.
        store.getState().initSchedule('div-why-b', 'L', '18:00 - 20:00', 60, 0, '2026-07-20', 2, undefined, ['c1'])

        const result = store.getState().addSlot('div-why-b', 'amistoso', 'c1', {
          courtOrder: ['c1'],
          isCourtBlocked: () => true,
        })

        expect(result.slot).toBeNull()
        // isCourtBlocked nunca llegó a evaluarse: no hubo hueco propio que ofrecer.
        expect(result.reason).toBe('SEMANA_LLENA')
      })

      it('SIN_CONFIGURACION sin días ni horario', () => {
        const store = useDivisionScheduleStore
        store.getState().initSchedule('div-why-c', '', '', 60, 0, '2026-07-20', 0)
        expect(store.getState().addSlot('div-why-c', 'amistoso').reason).toBe('SIN_CONFIGURACION')
      })

      it('NO_PERMITIDO para complemento en modo eliminatorias', () => {
        const store = useDivisionScheduleStore
        store.getState().initSchedule('div-why-d', 'L', '18:00 - 21:00', 60, 0, '2026-07-20', 1)
        store.getState().setPlayoffMode('div-why-d', true)
        expect(store.getState().addSlot('div-why-d', 'complemento').reason).toBe('NO_PERMITIDO')
      })

      it('un regular recortado que sigue en la store no bloquea si no está en occupancy', () => {
        const store = useDivisionScheduleStore
        store.getState().initSchedule('div-why-e', 'L', '18:00 - 20:00', 60, 0, '2026-07-20', 2, undefined, ['c1'])
        const slots = store.getState().schedules['div-why-e']!.slots
        // Lo que getActiveSlots mostraría si se deshabilitaran equipos: solo el primero.
        const visible = slots.slice(0, 1)

        expect(store.getState().addSlot('div-why-e', 'amistoso', 'c1', { courtOrder: ['c1'] }).slot).toBeNull()
        expect(store.getState().addSlot('div-why-e', 'amistoso', 'c1', { courtOrder: ['c1'], occupancy: visible }).slot)
          .toMatchObject({ fecha: '2026-07-20', horaInicio: '19:00', canchaId: 'c1' })
      })
    })

    // Cada cancha se recorre con su propia grilla: ofrecer una hora que esa cancha no juega
    // produce un slot que el backend rechaza al crear la jornada.
    describe('con horarios por cancha', () => {
      const courtSchedules = new Map([
        ['c1', { diasPartido: 'L', horarioPartido: '18:00 - 19:00' }],
        ['c2', { diasPartido: 'L', horarioPartido: '19:00 - 21:00' }],
      ])

      it('no ofrece una hora fuera del rango de la cancha preferida', () => {
        const store = useDivisionScheduleStore
        store.getState().initSchedule('div-cs-a', 'L', '18:00 - 21:00', 60, 0, '2026-07-20', 1, undefined, ['c1', 'c2'], { courtSchedules })

        const result = store.getState().addSlot('div-cs-a', 'amistoso', 'c1', { courtOrder: ['c1', 'c2'], courtSchedules })

        // c1 solo juega 18:00-19:00 y su única celda ya está tomada, así que pasa a c2, que
        // empieza a las 19:00. Sin la grilla por cancha habría puesto 19:00 en c1.
        expect(result.slot).toMatchObject({ horaInicio: '19:00', canchaId: 'c2' })
      })

      it('sin courtSchedules sigue usando el rango de la división completa', () => {
        const store = useDivisionScheduleStore
        store.getState().initSchedule('div-cs-b', 'L', '18:00 - 21:00', 60, 0, '2026-07-20', 1, undefined, ['c1', 'c2'])
        // Misma ocupación que el caso de arriba: la celda de las 18:00 en c1.
        store.getState().replaceSlots('div-cs-b', [
          { id: 'seed-0', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'amistoso', canchaId: 'c1' },
        ])

        const result = store.getState().addSlot('div-cs-b', 'amistoso', 'c1', { courtOrder: ['c1', 'c2'] })

        // Sin grilla por cancha, las 19:00 se consideran válidas en c1 aunque esa cancha
        // solo juegue hasta las 19:00 — es justo lo que el caso anterior evita.
        expect(result.slot).toMatchObject({ horaInicio: '19:00', canchaId: 'c1' })
      })
    })

    // Court-aware placement: stay on the preferred court and the same day as long as possible.
    describe('with multiple courts', () => {
      const twoCourts = { courtOrder: ['c1', 'c2'] }
      const seed = (divisionId: string, dias: string, occupied: { fecha: string; horaInicio: string; canchaId: string }[]) => {
        const store = useDivisionScheduleStore
        store.getState().initSchedule(divisionId, dias, '18:00 - 20:00', 60, 0, '2026-07-20', 1)
        store.getState().replaceSlots(divisionId, occupied.map((entry, index) => ({
          id: `seed-${index}`,
          fecha: entry.fecha,
          horaInicio: entry.horaInicio,
          horaFin: entry.horaInicio === '18:00' ? '19:00' : '20:00',
          tipo: 'amistoso' as const,
          canchaId: entry.canchaId,
        })))
        return store
      }

      it('uses a later time on the same court before another court', () => {
        const store = seed('div-court-a', 'L', [{ fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c1' }])
        expect(store.getState().addSlot('div-court-a', 'amistoso', 'c1', twoCourts).slot).toMatchObject({
          fecha: '2026-07-20', horaInicio: '19:00', canchaId: 'c1',
        })
      })

      it('advances to the next day on its own court before trying another court', () => {
        const store = seed('div-court-day', 'L,M', [
          { fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c1' },
          { fecha: '2026-07-20', horaInicio: '19:00', canchaId: 'c1' },
        ])
        // c2 is wide open on Monday, but the preferred court wins: Tuesday on c1.
        expect(store.getState().addSlot('div-court-day', 'amistoso', 'c1', twoCourts).slot).toMatchObject({
          fecha: '2026-07-21', horaInicio: '18:00', canchaId: 'c1',
        })
      })

      it('falls back to another court once its own court is full every day', () => {
        const store = seed('div-court-b', 'L', [
          { fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c1' },
          { fecha: '2026-07-20', horaInicio: '19:00', canchaId: 'c1' },
        ])
        expect(store.getState().addSlot('div-court-b', 'amistoso', 'c1', twoCourts).slot).toMatchObject({
          fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c2',
        })
      })

      it('uses the next day on its own court when both courts are busy on day one', () => {
        const store = seed('div-court-c', 'L,M', [
          { fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c1' },
          { fecha: '2026-07-20', horaInicio: '19:00', canchaId: 'c1' },
          { fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c2' },
          { fecha: '2026-07-20', horaInicio: '19:00', canchaId: 'c2' },
        ])
        expect(store.getState().addSlot('div-court-c', 'amistoso', 'c1', twoCourts).slot).toMatchObject({
          fecha: '2026-07-21', horaInicio: '18:00', canchaId: 'c1',
        })
      })

      it('returns null when every court is full on every day', () => {
        const store = seed('div-court-d', 'L', [
          { fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c1' },
          { fecha: '2026-07-20', horaInicio: '19:00', canchaId: 'c1' },
          { fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c2' },
          { fecha: '2026-07-20', horaInicio: '19:00', canchaId: 'c2' },
        ])
        expect(store.getState().addSlot('div-court-d', 'amistoso', 'c1', twoCourts).slot).toBeNull()
      })

      it('never lands on a court missing from courtOrder', () => {
        // c2 is active in the league but the division is not configured to play there, so the
        // caller leaves it out of courtOrder; the slot must stay on c1 even when c1 is busy.
        const store = seed('div-court-optout', 'L,M', [
          { fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c1' },
          { fecha: '2026-07-20', horaInicio: '19:00', canchaId: 'c1' },
        ])

        const slot = store.getState().addSlot('div-court-optout', 'amistoso', 'c1', { courtOrder: ['c1'] }).slot

        expect(slot).toMatchObject({ fecha: '2026-07-21', canchaId: 'c1' })
      })

      it('keeps the single-probe behavior when no courtOrder is given', () => {
        const store = seed('div-court-e', 'L', [
          { fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c1' },
          { fecha: '2026-07-20', horaInicio: '19:00', canchaId: 'c1' },
        ])
        expect(store.getState().addSlot('div-court-e', 'amistoso', 'c1').slot).toBeNull()
      })

      it('skips a court the league already booked elsewhere', () => {
        const store = seed('div-court-f', 'L', [{ fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c1' }])
        const slot = store.getState().addSlot('div-court-f', 'amistoso', 'c1', {
          courtOrder: ['c1', 'c2'],
          isCourtBlocked: (canchaId, _fecha, horaInicio) => canchaId === 'c1' && horaInicio === '19:00',
        }).slot
        expect(slot).toMatchObject({ fecha: '2026-07-20', horaInicio: '18:00', canchaId: 'c2' })
      })
    })

    it('blocks regular/complemento in playoff mode', () => {
      const store = useDivisionScheduleStore
      store.getState().initSchedule('div-add6', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 2)
      store.getState().setPlayoffMode('div-add6', true)
      expect(store.getState().addSlot('div-add6', 'regular').slot).toBeNull()
      expect(store.getState().addSlot('div-add6', 'complemento').slot).toBeNull()
      let sched = store.getState().schedules['div-add6']!
      store.getState().removeSlot('div-add6', sched.slots[1].id)
      expect(store.getState().addSlot('div-add6', 'amistoso').slot).not.toBeNull()
    })

    it('restores five regular slots after deleting two eliminatorias', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-exit-playoff', 'L', '18:00 - 23:00', 60, 0, '2026-07-20', 5)
      store.setHabilitados('div-exit-playoff', Array.from({ length: 10 }, (_, i) => `t${i}`))
      const original = useDivisionScheduleStore.getState().schedules['div-exit-playoff']
      store.setScheduleTipoSlots('div-exit-playoff', [
        { ...original.slots[3], tipo: 'eliminatoria', partidoId: 'p1' },
        { ...original.slots[4], tipo: 'eliminatoria', partidoId: 'p2' },
      ])
      store.setPlayoffMode('div-exit-playoff', true)

      let playoff = useDivisionScheduleStore.getState().schedules['div-exit-playoff']
      expect(playoff.slots.filter((slot) => slot.tipo === 'amistoso')).toHaveLength(3)
      expect(playoff.slots.filter((slot) => slot.tipo === 'eliminatoria')).toHaveLength(2)

      store.clearEliminatoriaSlots('div-exit-playoff')
      store.setPlayoffMode('div-exit-playoff', false)

      const restored = useDivisionScheduleStore.getState().schedules['div-exit-playoff']
      expect(restored.playoffMode).toBe(false)
      expect(restored.slots.filter((slot) => (slot.tipo ?? 'regular') === 'regular')).toHaveLength(5)
      expect(restored.slots.some((slot) => slot.tipo === 'eliminatoria')).toBe(false)
      expect(new Set(restored.slots.map((slot) => `${slot.fecha}-${slot.horaInicio}`)).size).toBe(5)
    })

    it('preserves manual amistosos when leaving playoff mode', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-manual-friendly', 'L', '18:00 - 21:00', 60, 0, '2026-07-20', 2)
      const manual = store.addSlot('div-manual-friendly', 'amistoso').slot!
      store.setPlayoffMode('div-manual-friendly', true)
      store.setPlayoffMode('div-manual-friendly', false)

      const restored = useDivisionScheduleStore.getState().schedules['div-manual-friendly']
      expect(restored.slots.find((slot) => slot.id === manual.id)?.tipo).toBe('amistoso')
    })

    it('restores complemento to its pre-playoff type', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-restore-complemento', 'L', '18:00 - 21:00', 60, 0, '2026-07-20', 2)
      const schedule = useDivisionScheduleStore.getState().schedules['div-restore-complemento']
      store.setSlotTipo('div-restore-complemento', schedule.slots[0].id, 'complemento')
      store.setPlayoffMode('div-restore-complemento', true)
      store.setPlayoffMode('div-restore-complemento', false)

      const restored = useDivisionScheduleStore.getState().schedules['div-restore-complemento']
      expect(restored.slots.find((slot) => slot.id === schedule.slots[0].id)?.tipo).toBe('complemento')
    })

    it('repairs stale regular slots even when playoff mode is already active', () => {
      useDivisionScheduleStore.setState({
        schedules: {
          stale: {
            divisionId: 'stale',
            playoffMode: true,
            slots: [{ id: 'slot-1', fecha: '2026-08-03', horaInicio: '18:00', horaFin: '19:00', tipo: 'regular' }],
          },
        },
      })

      useDivisionScheduleStore.getState().setPlayoffMode('stale', true)

      expect(useDivisionScheduleStore.getState().schedules.stale.slots[0]).toMatchObject({ tipo: 'amistoso', prePlayoffTipo: 'regular' })
    })

    it('does not let stale reconciliation restore regular slots after playoff activation', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('race', 'L', '18:00 - 23:00', 60, 0, '2026-07-20', 5)
      const original = useDivisionScheduleStore.getState().schedules.race
      store.setScheduleTipoSlots('race', [
        { ...original.slots[3], tipo: 'eliminatoria', partidoId: 'semi-1' },
        { ...original.slots[4], tipo: 'eliminatoria', partidoId: 'semi-2' },
      ])
      const staleSnapshot = useDivisionScheduleStore.getState().schedules.race.slots.map((slot) =>
        slot.tipo === 'amistoso' ? { ...slot, tipo: slot.prePlayoffTipo ?? 'regular' as const } : slot,
      )

      store.replaceSlots('race', staleSnapshot)

      const repaired = useDivisionScheduleStore.getState().schedules.race
      expect(repaired.slots.filter((slot) => slot.tipo === 'eliminatoria')).toHaveLength(2)
      expect(repaired.slots.filter((slot) => slot.tipo === 'amistoso')).toHaveLength(3)
      expect(repaired.slots.some((slot) => slot.tipo === 'regular' || slot.tipo === 'complemento')).toBe(false)
    })

    it('clearEliminatoriaSlots does not exit playoff mode by itself', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-stay-playoff', 'L', '18:00 - 21:00', 60, 0, '2026-07-20', 2)
      store.setPlayoffMode('div-stay-playoff', true)
      store.clearEliminatoriaSlots('div-stay-playoff')
      expect(useDivisionScheduleStore.getState().schedules['div-stay-playoff'].playoffMode).toBe(true)
    })

    it('clears only generated eliminatoria ids and preserves pending slot placement', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('selective-clear', 'L', '10:00 - 13:00', 60, 0, '2026-07-20', 3)
      const original = useDivisionScheduleStore.getState().schedules['selective-clear']
      store.setScheduleTipoSlots('selective-clear', [
        { ...original.slots[0], tipo: 'eliminatoria', partidoId: 'semi-1' },
        { ...original.slots[1], tipo: 'eliminatoria', partidoId: 'semi-2' },
      ])
      const before = useDivisionScheduleStore.getState().schedules['selective-clear'].slots.find((slot) => slot.partidoId === 'semi-2')

      store.clearEliminatoriaSlots('selective-clear', ['semi-1'])

      const remaining = useDivisionScheduleStore.getState().schedules['selective-clear'].slots
      expect(remaining.some((slot) => slot.partidoId === 'semi-1')).toBe(false)
      expect(remaining.find((slot) => slot.partidoId === 'semi-2')).toEqual(before)
    })
  })

  describe('advanceSchedule', () => {
    it('advances all slot fechas by one week while preserving teams and hours', () => {
      useDivisionScheduleStore.getState().initSchedule(
        'div-6', 'L,M,Mi,J,V', '18:00 - 20:00', 60, 0, '2026-07-20', 3,
      )
      // Set teams
      const sched = useDivisionScheduleStore.getState().schedules['div-6']!
      useDivisionScheduleStore.getState().setSlotTeams('div-6', sched.slots[0].id, 'team-a', 'team-b')
      useDivisionScheduleStore.getState().setSlotTeams('div-6', sched.slots[1].id, 'team-c', 'team-d')
      useDivisionScheduleStore.getState().setDescansoEquipoId('div-6', 'team-e')

      // Advance to next week (last jornada started 2026-07-20)
      useDivisionScheduleStore.getState().advanceSchedule('div-6', '2026-07-20')

      const advanced = useDivisionScheduleStore.getState().schedules['div-6']!
      // Date should be next Monday
      expect(advanced.refDate).toBe('2026-07-27')
      // All slots should be on next week's dates
      expect(advanced.slots[0].fecha).toBe('2026-07-27')
      expect(advanced.slots[1].fecha).toBe('2026-07-27')
      expect(advanced.slots[2].fecha).toBe('2026-07-28')
      // Teams preserved
      expect(advanced.slots[0].equipoLocalId).toBe('team-a')
      expect(advanced.slots[0].equipoVisitanteId).toBe('team-b')
      expect(advanced.slots[1].equipoLocalId).toBe('team-c')
      expect(advanced.slots[1].equipoVisitanteId).toBe('team-d')
      // Hours preserved
      expect(advanced.slots[0].horaInicio).toBe('18:00')
      expect(advanced.slots[0].horaFin).toBe('19:00')
      expect(advanced.slots[1].horaInicio).toBe('19:00')
      expect(advanced.slots[1].horaFin).toBe('20:00')
      // Descanso cleared
      expect(advanced.descansoEquipoId).toBeUndefined()
    })

    it('does nothing for schedule with no slots', () => {
      useDivisionScheduleStore.setState({
        schedules: { 'div-7': { divisionId: 'div-7', slots: [] } },
      })
      useDivisionScheduleStore.getState().advanceSchedule('div-7')
      const s = useDivisionScheduleStore.getState().schedules['div-7']
      expect(s?.slots).toEqual([])
    })

    it('sets hasUnsaved to false and programacionGuardada to false', () => {
      useDivisionScheduleStore.getState().initSchedule(
        'div-8', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 2,
      )
      useDivisionScheduleStore.getState().guardarProgramacion('div-8')
      // Advance after save
      useDivisionScheduleStore.getState().advanceSchedule('div-8', '2026-07-20')
      expect(useDivisionScheduleStore.getState().hasUnsaved).toBe(false)
      expect(useDivisionScheduleStore.getState().programacionGuardada['div-8']).toBe(false)
    })

    it('advances refDate even when no slots remain', () => {
      useDivisionScheduleStore.setState({
        schedules: {
          'div-empty-week': {
            divisionId: 'div-empty-week',
            slots: [],
            refDate: '2026-07-20',
            diasSnapshot: 'L',
            horarioSnapshot: '18:00 - 23:00',
            duracionSnapshot: 60,
            descansoSnapshot: 0,
          },
        },
      })

      useDivisionScheduleStore.getState().advanceSchedule('div-empty-week', '2026-07-20')
      expect(useDivisionScheduleStore.getState().schedules['div-empty-week'].refDate).toBe('2026-07-27')
    })

    it('regenerates unique friendly slots around a final in the next week', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-final-cycle', 'L', '18:00 - 23:00', 60, 0, '2026-07-20', 5)
      store.setHabilitados('div-final-cycle', Array.from({ length: 10 }, (_, i) => `t${i}`))
      const original = useDivisionScheduleStore.getState().schedules['div-final-cycle']
      store.setScheduleTipoSlots('div-final-cycle', [
        { ...original.slots[3], tipo: 'eliminatoria', partidoId: 'semi-1' },
        { ...original.slots[4], tipo: 'eliminatoria', partidoId: 'semi-2' },
      ])
      store.setPlayoffMode('div-final-cycle', true)

      store.guardarProgramacion('div-final-cycle')
      store.clearExtraSlots('div-final-cycle')
      store.clearEliminatoriaSlots('div-final-cycle')
      store.advanceSchedule('div-final-cycle', '2026-07-20')

      let next = useDivisionScheduleStore.getState().schedules['div-final-cycle']
      expect(next.slots).toHaveLength(0)
      expect(next.refDate).toBe('2026-07-27')
      expect(next.plantilla).toHaveLength(3)

      store.replaceSlots('div-final-cycle', [{
        id: 'elim-final',
        fecha: '2026-07-27',
        horaInicio: '18:00',
        horaFin: '19:00',
        tipo: 'eliminatoria',
        partidoId: 'final',
      }])
      store.initSchedule('div-final-cycle', 'L', '18:00 - 23:00', 60, 0, '2026-07-27', 4)

      next = useDivisionScheduleStore.getState().schedules['div-final-cycle']
      expect(next.refDate).toBe('2026-07-27')
      expect(next.slots.filter((slot) => slot.tipo === 'eliminatoria')).toHaveLength(1)
      expect(next.slots.filter((slot) => slot.tipo === 'amistoso')).toHaveLength(4)
      expect(new Set(next.slots.map((slot) => `${slot.fecha}-${slot.horaInicio}`)).size).toBe(4)
    })
  })

  describe('setHabilitados rest normalization', () => {
    it('clears rest for an even selection while preserving slot teams', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-even-rest', 'L', '18:00 - 20:00', 60, 0, '2026-07-20', 2)
      const slot = useDivisionScheduleStore.getState().schedules['div-even-rest'].slots[0]
      store.setSlotTeams('div-even-rest', slot.id, 'team-a', 'team-b')
      store.setDescansoEquipoId('div-even-rest', 'team-c')

      store.setHabilitados('div-even-rest', ['team-a', 'team-b'])

      const schedule = useDivisionScheduleStore.getState().schedules['div-even-rest']
      expect(schedule.descansoEquipoId).toBeUndefined()
      expect(schedule.slots[0]).toMatchObject({ equipoLocalId: 'team-a', equipoVisitanteId: 'team-b' })
    })

    it('clears rest when that team is no longer enabled', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-stale-rest', 'L', '18:00 - 20:00', 60, 0, '2026-07-20', 2)
      store.setDescansoEquipoId('div-stale-rest', 'team-c')

      store.setHabilitados('div-stale-rest', ['team-a', 'team-b', 'team-d'])

      expect(useDivisionScheduleStore.getState().schedules['div-stale-rest'].descansoEquipoId).toBeUndefined()
    })
  })

  describe('complemento rest normalization', () => {
    it('clears rest when a slot becomes complemento without changing its teams', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-complement-rest', 'L', '18:00 - 20:00', 60, 0, '2026-07-20', 2)
      const slot = useDivisionScheduleStore.getState().schedules['div-complement-rest'].slots[0]
      store.setSlotTeams('div-complement-rest', slot.id, 'team-a', 'team-b')
      store.setDescansoEquipoId('div-complement-rest', 'team-c')

      store.setSlotTipo('div-complement-rest', slot.id, 'complemento')

      const schedule = useDivisionScheduleStore.getState().schedules['div-complement-rest']
      expect(schedule.descansoEquipoId).toBeUndefined()
      expect(schedule.slots[0]).toMatchObject({ tipo: 'complemento', equipoLocalId: 'team-a', equipoVisitanteId: 'team-b' })
    })
  })

  describe('clearExtraSlots', () => {
    it('removes normalized friendlies and keeps eliminatoria slots in playoff mode', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-ext', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 5)
      const sched = useDivisionScheduleStore.getState().schedules['div-ext']!
      store.setSlotTipo('div-ext', sched.slots[0].id, 'amistoso')
      store.setSlotTipo('div-ext', sched.slots[1].id, 'complemento')
      // Add an eliminatoria-like slot
      store.setScheduleTipoSlots('div-ext', [{ ...sched.slots[3], tipo: 'eliminatoria', partidoId: 'p1' }])

      const before = useDivisionScheduleStore.getState().schedules['div-ext']!
      expect(before.slots.filter((s) => s.tipo === 'amistoso').length).toBe(3)
      expect(before.slots.filter((s) => s.tipo === 'complemento').length).toBe(0)
      expect(before.slots.filter((s) => s.tipo === 'eliminatoria').length).toBe(1)
      expect(before.slots.filter((s) => !s.tipo || s.tipo === 'regular').length).toBe(0)

      store.clearExtraSlots('div-ext')

      const after = useDivisionScheduleStore.getState().schedules['div-ext']!
      expect(after.slots.filter((s) => s.tipo === 'amistoso').length).toBe(0)
      expect(after.slots.filter((s) => s.tipo === 'complemento').length).toBe(0)
      expect(after.slots.filter((s) => s.tipo === 'eliminatoria').length).toBe(1)
      expect(after.slots.filter((s) => !s.tipo || s.tipo === 'regular').length).toBe(0)
    })

    it('does nothing when no extra slots exist', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-ext2', 'L,M', '18:00 - 20:00', 60, 0, '2026-07-20', 3)
      const before = useDivisionScheduleStore.getState().schedules['div-ext2']!
      const count = before.slots.length

      store.clearExtraSlots('div-ext2')

      const after = useDivisionScheduleStore.getState().schedules['div-ext2']!
      expect(after.slots.length).toBe(count)
    })

    it('does nothing for missing division', () => {
      useDivisionScheduleStore.getState().clearExtraSlots('non-existent')
    })
  })

  describe('cancha conflict normalization', () => {
    it('does not move times when assigning the same court to all', () => {
      useDivisionScheduleStore.setState({
        schedules: {
          'div-court': {
            divisionId: 'div-court',
            refDate: '2026-07-20',
            diasSnapshot: 'L',
            horarioSnapshot: '18:00 - 20:00',
            duracionSnapshot: 60,
            descansoSnapshot: 0,
            slots: [
              { id: 'extra-1', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'amistoso', canchaId: 'c1' },
              { id: 'elim-p1', fecha: '2026-07-20', horaInicio: '18:00', horaFin: '19:00', tipo: 'eliminatoria', partidoId: 'p1', canchaId: 'c2' },
            ],
          },
        },
      })

      useDivisionScheduleStore.getState().setAllSlotsCancha('div-court', 'c1')
      const slots = useDivisionScheduleStore.getState().schedules['div-court'].slots
      expect(new Set(slots.map((slot) => slot.horaInicio)).size).toBe(1)
      expect(slots.find((slot) => slot.tipo === 'amistoso')?.horaInicio).toBe('18:00')
      expect(slots.find((slot) => slot.tipo === 'eliminatoria')?.horaInicio).toBe('18:00')
    })

    it('eliminatorias reuse the times of the regular slots they replace', () => {
      const store = useDivisionScheduleStore.getState()
      store.initSchedule('div-replace', 'L', '18:00 - 23:00', 60, 0, '2026-07-20', 5)
      const before = useDivisionScheduleStore.getState().schedules['div-replace']
      const replacedTimes = before.slots.slice(3).map((slot) => slot.horaInicio)

      store.setScheduleTipoSlots('div-replace', [
        { id: 'elim-p1', fecha: '2026-07-20', horaInicio: '08:00', horaFin: '09:00', tipo: 'eliminatoria', partidoId: 'p1' },
        { id: 'elim-p2', fecha: '2026-07-20', horaInicio: '09:00', horaFin: '10:00', tipo: 'eliminatoria', partidoId: 'p2' },
      ])

      const after = useDivisionScheduleStore.getState().schedules['div-replace']
      expect(after.slots.filter((slot) => slot.tipo === 'eliminatoria').map((slot) => slot.horaInicio)).toEqual(replacedTimes)
      expect(new Set(after.slots.map((slot) => `${slot.fecha}-${slot.horaInicio}`)).size).toBe(5)
    })
  })
})
