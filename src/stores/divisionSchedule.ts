import { create } from "zustand"
import { isValidDateStr } from '@/shared/utils/civil-date'
import { persist, createJSONStorage } from "zustand/middleware"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { parseDiasPartido } from "@/shared/utils/parse-dias-partido"
import { generateTimeSlots, isTimeSlotWithinRanges } from "@/shared/utils/time-range"
import { isTimeOccupied, type OccupiableSlot } from "@/shared/utils/time-occupancy"

export const SLOT_DISTRIBUTION_VERSION = 2

export interface TimeSlotConfig {
  id: string
  fecha: string
  horaInicio: string
  horaFin: string
  equipoLocalId?: string
  equipoVisitanteId?: string
  tipo?: 'regular' | 'complemento' | 'amistoso' | 'eliminatoria'
  canchaId?: string
  partidoId?: string
  rondaNombre?: string
  llave?: number
  prePlayoffTipo?: 'regular' | 'complemento'
}

/**
 * Por qué no se pudo colocar un slot. Sin esto la pantalla traducía cualquier fallo a un único
 * "no hay horarios disponibles", que es engañoso: la causa más común son las reservas de **otras**
 * divisiones, que en Programación no se ven.
 */
export type AddSlotFailure = 'SIN_CONFIGURACION' | 'SEMANA_LLENA' | 'CANCHAS_OCUPADAS' | 'NO_PERMITIDO'

export interface AddSlotResult {
  slot: TimeSlotConfig | null
  reason: AddSlotFailure | null
}

/**
 * Mover la programación a la semana de la última jornada solo tiene sentido cuando es una
 * **plantilla semanal**, o sea una liga. Un cuadro de eliminatorias son fechas concretas: mapear
 * cada slot a su día de la semana amontonaría dos partidos de sábados distintos en la misma fecha
 * y hora, y la app después rechaza ese solape.
 */
export interface WeeklySyncOptions {
  initialDate?: string
  /** Por omisión `true`: un llamador que no la pase conserva el comportamiento de siempre. */
  faseLiga?: boolean
}

export interface PlantillaSlot {
  diaSemana: number
  horaInicio: string
  horaFin: string
  tipo?: TimeSlotConfig['tipo']
  canchaId?: string
}

export interface DivisionSchedule {
  weekChoice?: { monday: string; context: string }
  minimumDate?: string
  initialDateSnapshot?: string
  divisionId: string
  slots: TimeSlotConfig[]
  plantilla?: PlantillaSlot[]
  refDate?: string
  horarioSnapshot?: string
  diasSnapshot?: string
  duracionSnapshot?: number
  descansoSnapshot?: number
  descansoEquipoId?: string
  playoffMode?: boolean
  courtSchedulesSnapshot?: string
  slotDistributionVersion?: number
}

interface DivisionScheduleState {
  selectWeek: (divisionId: string, choice: DivisionSchedule["weekChoice"]) => void
  applyWeek: (draft: DivisionSchedule) => void
  schedules: Record<string, DivisionSchedule>
  habilitados: Record<string, string[]>
  programacionGuardada: Record<string, boolean>
  initSchedule: (divisionId: string, diasPartido: string, horarioPartido: string, duracionPartido: number, descanso: number, refDate?: string, maxSlots?: number, habilitados?: string[], courtIds?: string[], options?: { courtSchedules?: Map<string, CourtScheduleConfig>; initialDate?: string }) => void
  getSchedule: (divisionId: string) => DivisionSchedule | undefined
  setSlotTeams: (divisionId: string, slotId: string, localId?: string, visitanteId?: string) => void
  setSlotTipo: (divisionId: string, slotId: string, tipo: 'regular' | 'complemento' | 'amistoso' | 'eliminatoria') => void
  setSlotCancha: (divisionId: string, slotId: string, canchaId: string | undefined, time?: { fecha?: string; horaInicio: string; horaFin: string }) => void
  setAllSlotsCancha: (divisionId: string, canchaId: string) => void
  setSlotPartido: (divisionId: string, slotId: string, data: { partidoId?: string; equipoLocalId?: string; equipoVisitanteId?: string; rondaNombre?: string; llave?: number }) => void
  setScheduleTipoSlots: (divisionId: string, slots: TimeSlotConfig[]) => void
  replaceSlots: (divisionId: string, slots: TimeSlotConfig[]) => void
  clearEliminatoriaSlots: (divisionId: string, partidoIds?: string[]) => void
  clearExtraSlots: (divisionId: string) => void
  resetSchedule: (divisionId: string) => void
  setDescansoEquipoId: (divisionId: string, equipoId: string | undefined) => void
  clearSlot: (divisionId: string, slotId: string) => void
  addSlot: (
    divisionId: string,
    tipo: 'regular' | 'amistoso' | 'complemento',
    canchaId?: string,
    options?: {
      courtOrder?: (string | undefined)[]
      isCourtBlocked?: (canchaId: string | undefined, fecha: string, horaInicio: string, horaFin: string) => boolean
      /** Ocupación a respetar. Por omisión los slots de la store; la pantalla pasa los visibles. */
      occupancy?: OccupiableSlot[]
      /** Días y rango de cada cancha, para no ofrecer una hora que esa cancha no juega. */
      courtSchedules?: Map<string, CourtScheduleConfig>
    },
  ) => AddSlotResult
  removeSlot: (divisionId: string, slotId: string) => void
  moveSlotToTime: (divisionId: string, slotId: string, newHoraInicio: string, newHoraFin: string) => boolean
  setPlayoffMode: (divisionId: string, active: boolean) => void
  setHabilitados: (divisionId: string, equipoIds: string[]) => void
  replaceEquipoId: (divisionId: string, oldId: string, newId: string) => void
  guardarProgramacion: (divisionId: string) => void
  advanceSchedule: (divisionId: string, lastJornadaFechaInicio?: string | null, options?: WeeklySyncOptions) => void
  syncSchedule: (divisionId: string, lastJornadaFechaInicio?: string | null, options?: WeeklySyncOptions) => void
  rewindSchedule: (divisionId: string) => void
  clearScheduleTeams: (divisionId: string) => void
  hasUnsaved: boolean
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number)
  return h * 60 + (m || 0)
}

function minutesToTime(m: number): string {
  const h = Math.floor(m / 60)
  const min = m % 60
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`
}

function getDayOfWeek(fecha: string): number {
  if (!isValidDateStr(fecha)) return 1
  const [y, m, d] = fecha.split("-").map(Number)
  return new Date(y, m - 1, d).getDay()
}

function formatDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

export { isValidDateStr } from '@/shared/utils/civil-date'

export function localDateFromString(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number)
  return new Date(y, m - 1, d)
}

function getMondayOfThisWeek(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d
}

function nextMondayFrom(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  const daysUntilMonday = day === 0 ? 1 : 8 - day
  d.setDate(d.getDate() + daysUntilMonday)
  return d
}

export function sortValidDays(days: number[]): number[] {
  return [...days].sort((a, b) => {
    const na = a === 0 ? 7 : a
    const nb = b === 0 ? 7 : b
    return na - nb
  })
}

export function isSlotAuto(sl: TimeSlotConfig): boolean {
  return sl.id.startsWith('slot-')
}

export function isSlotManual(sl: TimeSlotConfig): boolean {
  return sl.id.startsWith('extra-')
}

/**
 * Un slot se puede borrar solo si no forma parte del cupo derivado de los equipos. Los
 * regulares son `floor(equipos / 2)` y se ajustan habilitando o deshabilitando equipos, no
 * borrándolos; los de eliminatoria los manda el bracket. Amistosos y complementos son los
 * únicos que el usuario agrega y quita a mano.
 */
export function canDeleteSlot(slot: Pick<TimeSlotConfig, 'tipo'>): boolean {
  const tipo = slot.tipo ?? 'regular'
  return tipo === 'amistoso' || tipo === 'complemento'
}

export function normalizePlayoffSlotTypes(slots: TimeSlotConfig[]): TimeSlotConfig[] {
  return slots.map((slot) => {
    if (slot.tipo === 'eliminatoria' || slot.tipo === 'amistoso') return slot
    const prePlayoffTipo = slot.prePlayoffTipo ?? (slot.tipo === 'complemento' ? 'complemento' : 'regular')
    return { ...slot, tipo: 'amistoso', prePlayoffTipo }
  })
}

export function ensureUniqueSlotIds(slots: TimeSlotConfig[]): TimeSlotConfig[] {
  const reservedEliminatoriaIds = new Set(
    slots.filter((slot) => slot.tipo === 'eliminatoria' && slot.partidoId).map((slot) => `elim-${slot.partidoId}`),
  )
  const usedIds = new Set<string>()
  const seenEliminatoria = new Set<string>()
  const signatures = new Map<string, string>()
  let repairedIndex = 0
  const result: TimeSlotConfig[] = []

  for (const original of slots) {
    if (original.tipo === 'eliminatoria' && original.partidoId) {
      if (seenEliminatoria.has(original.partidoId)) continue
      seenEliminatoria.add(original.partidoId)
    }

    const slot = { ...original }
    const canonicalEliminatoriaId = slot.tipo === 'eliminatoria' && slot.partidoId ? `elim-${slot.partidoId}` : null
    let id = canonicalEliminatoriaId ?? slot.id
    const signature = `${slot.fecha}|${slot.horaInicio}|${slot.horaFin}|${slot.tipo ?? 'regular'}|${slot.partidoId ?? ''}`

    if (!canonicalEliminatoriaId && (usedIds.has(id) || reservedEliminatoriaIds.has(id))) {
      if (usedIds.has(id) && signatures.get(id) === signature) continue
      const prefix = isSlotManual(slot) ? 'extra' : 'slot'
      do {
        id = `${prefix}-repaired-${repairedIndex++}`
      } while (usedIds.has(id) || reservedEliminatoriaIds.has(id))
    }

    slot.id = id
    usedIds.add(id)
    signatures.set(id, signature)
    result.push(slot)
  }

  return result
}

export interface PlayoffSlotCandidate {
  fecha: string
  horaInicio: string
  horaFin: string
  canchaId?: string
}

export interface PendingPlayoffSlot {
  id: string
  rondaNombre: string
  llave: number
  equipoLocalId: string | null
  equipoVisitanteId: string | null
}

export function reconcilePlayoffSlots(
  slots: TimeSlotConfig[],
  newMatches: PendingPlayoffSlot[],
  targetAutoAmistosos: number,
  candidates: PlayoffSlotCandidate[],
): TimeSlotConfig[] {
  const reservedForNewMatches = new Set(candidates.slice(0, newMatches.length).map((candidate) => `${candidate.fecha}|${candidate.horaInicio}`))
  const playoffSlots = normalizePlayoffSlotTypes(slots).filter((slot) =>
    isSlotManual(slot) || slot.tipo !== 'amistoso' || !reservedForNewMatches.has(`${slot.fecha}|${slot.horaInicio}`)
  )
  const autoAmistosos = playoffSlots.filter((slot) => slot.tipo === 'amistoso' && !isSlotManual(slot))
  const keptAutoAmistosos = new Set(autoAmistosos.slice(0, targetAutoAmistosos))
  const normalized = autoAmistosos.length > targetAutoAmistosos
    ? playoffSlots.filter((slot) => slot.tipo !== 'amistoso' || isSlotManual(slot) || keptAutoAmistosos.has(slot))
    : [...playoffSlots]

  const currentAutoCount = normalized.filter((slot) => slot.tipo === 'amistoso' && !isSlotManual(slot)).length
  const missingAutoCount = Math.max(0, targetAutoAmistosos - currentAutoCount)
  if (newMatches.length === 0 && missingAutoCount === 0) return ensureUniqueSlotIds(normalized)

  const occupied = new Set(normalized.map((slot) => `${slot.fecha}|${slot.horaInicio}`))
  const usedIds = new Set(normalized.map((slot) => slot.id))
  const added: TimeSlotConfig[] = []
  let candidateIndex = 0
  let slotId = 0

  const nextCandidate = () => {
    while (candidateIndex < candidates.length) {
      const candidate = candidates[candidateIndex++]
      if (!candidate) continue
      const key = `${candidate.fecha}|${candidate.horaInicio}`
      if (occupied.has(key)) continue
      occupied.add(key)
      return candidate
    }
    return null
  }

  for (const match of newMatches) {
    const candidate = nextCandidate()
    if (!candidate) break
    const id = `elim-${match.id}`
    usedIds.add(id)
    added.push({
      ...candidate,
      id,
      tipo: 'eliminatoria',
      partidoId: match.id,
      rondaNombre: match.rondaNombre,
      llave: match.llave,
      equipoLocalId: match.equipoLocalId ?? undefined,
      equipoVisitanteId: match.equipoVisitanteId ?? undefined,
    })
  }

  for (let i = 0; i < missingAutoCount; i++) {
    const candidate = nextCandidate()
    if (!candidate) break
    while (usedIds.has(`slot-${slotId}`)) slotId++
    const id = `slot-${slotId++}`
    usedIds.add(id)
    added.push({ ...candidate, id, tipo: 'amistoso' })
  }

  return ensureUniqueSlotIds([...normalized, ...added])
}

export function getActiveSlots(
  slots: TimeSlotConfig[],
  equipoCount: number,
  playoffMode?: boolean,
  courtOrder: string[] = [],
): TimeSlotConfig[] {
  const regLike: TimeSlotConfig[] = []
  const specials: TimeSlotConfig[] = []
  const elimSeen = new Set<string>()
  const eliminatorias: TimeSlotConfig[] = []

  for (const sl of slots) {
    if (sl.tipo === 'eliminatoria') {
      if (!sl.partidoId) continue
      if (elimSeen.has(sl.partidoId)) continue
      elimSeen.add(sl.partidoId)
      eliminatorias.push(sl)
    } else if (sl.tipo === 'complemento') {
      specials.push(sl)
    } else if (sl.tipo === 'amistoso' && (!playoffMode || isSlotManual(sl))) {
      specials.push(sl)
    } else {
      regLike.push(sl)
    }
  }

  const baseNeeded = Math.floor(equipoCount / 2)
  const needed = Math.max(0, baseNeeded - eliminatorias.length)

  // Trim from the end of the last court: rank by court, then day, then time. Slots with no
  // court rank last (dropped first); with a single court everything ties and the day/time
  // tiebreak makes it drop the latest match instead.
  const courtRank = (canchaId?: string) => {
    const index = courtOrder.indexOf(canchaId ?? '')
    return index === -1 ? Number.MAX_SAFE_INTEGER : index
  }
  const ranked = [...regLike].sort((a, b) =>
    courtRank(a.canchaId) - courtRank(b.canchaId)
    || a.fecha.localeCompare(b.fecha)
    || timeToMinutes(a.horaInicio) - timeToMinutes(b.horaInicio)
    || a.id.localeCompare(b.id))
  const keep = new Set(ranked.slice(0, needed).map((slot) => slot.id))

  // Filter the original array so the output order is untouched — only which slots survive changes.
  return [...regLike.filter((slot) => keep.has(slot.id)), ...specials, ...eliminatorias]
}

export function computeRefDateFromJornada(fechaInicio: string | null | undefined): string | undefined {
  if (!fechaInicio) return undefined
  const datePart = fechaInicio.split("T")[0]
  const [y, m, d] = datePart.split("-").map(Number)
  const fecha = new Date(y, m - 1, d)
  if (isNaN(fecha.getTime())) return undefined
  const day = fecha.getDay()
  const diff = day === 0 ? -6 : 1 - day
  fecha.setDate(fecha.getDate() + diff)
  fecha.setDate(fecha.getDate() + 7)
  return formatDate(fecha)
}

/** Días y horario de una cancha concreta, para generar su propia grilla. */
export interface CourtScheduleConfig {
  diasPartido: string
  horarioPartido: string
}

/** Fecha local mínima para una programación nueva: nunca el mismo día. */
function tomorrowDate(): string {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  return formatDate(date)
}

/** Semana del próximo día de juego desde mañana; una referencia explícita manda. */
export function weekMondayFor(refDate?: string, diasPartido = '', courtSchedules?: Map<string, CourtScheduleConfig>): Date {
  if (refDate && isValidDateStr(refDate)) return getMondayOfThisWeek(localDateFromString(refDate))
  const days = courtSchedules && courtSchedules.size > 0
    ? [...courtSchedules.values()].flatMap((config) => parseDiasPartido(config.diasPartido))
    : parseDiasPartido(diasPartido)
  const date = localDateFromString(tomorrowDate())
  for (let offset = 0; offset < 7; offset++) {
    if (days.includes(date.getDay())) return getMondayOfThisWeek(date)
    date.setDate(date.getDate() + 1)
  }
  return nextMondayFrom(new Date())
}

/** The saved start day only anchors the first jornada; later ones follow the last jornada. */
export function scheduleReferenceDate(lastJornadaDate?: string | null, initialDate?: string | null, diasPartido = '', courtSchedules?: Map<string, CourtScheduleConfig>): string | undefined {
  if (lastJornadaDate) return computeRefDateFromJornada(lastJornadaDate)
  const start = initialDate?.split('T')[0]
  if (!start || !isValidDateStr(start)) return undefined
  const days = courtSchedules?.size
    ? [...courtSchedules.values()].flatMap((config) => parseDiasPartido(config.diasPartido))
    : parseDiasPartido(diasPartido)
  const date = localDateFromString(start)
  for (let offset = 0; offset < 7; offset++) {
    if (days.includes(date.getDay())) return formatDate(date)
    date.setDate(date.getDate() + 1)
  }
  return start
}

/** Un hueco posible de la semana: fecha, hora y la cancha que lo ofrece. */
export interface SlotCandidate {
  fecha: string
  horaInicio: string
  horaFin: string
  canchaId?: string
}

/**
 * Dónde puede ir un slot, decidido en un solo lugar.
 *
 * Con configuración por cancha arma una grilla por cancha usando **sus** días y **su** rango;
 * sin ella cae al comportamiento legacy de días y horario únicos para toda la división. Los
 * candidatos salen ordenados por (fecha, hora, orden de cancha), así la semana se llena en
 * paralelo entre canchas en vez de agotar una antes de empezar la siguiente.
 *
 * Esto también levanta el techo de capacidad: con una grilla por cancha la semana admite
 * `días × horarios × canchas` partidos, no `días × horarios`.
 */
export function buildSlotCandidates(
  courtSchedules: Map<string, CourtScheduleConfig> | undefined,
  diasPartido: string,
  horarioPartido: string,
  duracion: number,
  descanso: number,
  weekMonday: Date,
  courtIds: string[] = [],
  minimumDate?: string,
): SlotCandidate[] {
  const perCourt: [string | undefined, CourtScheduleConfig][] = courtSchedules && courtSchedules.size > 0
    ? [...courtSchedules.entries()]
    : [[courtIds.length === 1 ? courtIds[0] : undefined, { diasPartido, horarioPartido }]]

  const candidates: (SlotCandidate & { courtIndex: number })[] = []
  perCourt.forEach(([canchaId, config], courtIndex) => {
    const dayTimeSlots = generateTimeSlots(config.horarioPartido, duracion, descanso)
    if (dayTimeSlots.length === 0) return
    for (const day of sortValidDays(parseDiasPartido(config.diasPartido))) {
      const d = new Date(weekMonday)
      d.setDate(d.getDate() + (day === 0 ? 6 : day - 1))
      const fecha = formatDate(d)
      if (minimumDate && fecha < minimumDate) continue
      for (const ts of dayTimeSlots) {
        candidates.push({ fecha, horaInicio: ts.horaInicio, horaFin: ts.horaFin, canchaId, courtIndex })
      }
    }
  })

  candidates.sort((a, b) => a.fecha.localeCompare(b.fecha)
    || timeToMinutes(a.horaInicio) - timeToMinutes(b.horaInicio)
    || a.courtIndex - b.courtIndex)

  return candidates.map(({ courtIndex: _courtIndex, ...candidate }) => candidate)
}

/** Clave de ocupación de un hueco. Lleva la cancha: el mismo horario puede repetirse en canchas
 *  distintas, y una cancha llena no debe bloquear a las demás. */
export function slotOccupancyKey(candidate: { canchaId?: string; fecha: string; horaInicio: string }): string {
  return `${candidate.canchaId ?? ''}|${candidate.fecha}|${candidate.horaInicio}`
}

export function generateSlots(
  diasPartido: string,
  horarioPartido: string,
  duracion: number,
  descanso: number,
  refDate?: string,
  maxSlots?: number,
  courtIds: string[] = [],
  courtSchedules?: Map<string, CourtScheduleConfig>,
  initialDate?: string,
): TimeSlotConfig[] {
  if (maxSlots === 0) return []

  const candidates = buildSlotCandidates(
    courtSchedules,
    diasPartido,
    horarioPartido,
    duracion,
    descanso,
    weekMondayFor(refDate, diasPartido, courtSchedules),
    courtIds,
    initialDate ?? (refDate && isValidDateStr(refDate) ? undefined : tomorrowDate()),
  )

  return candidates.slice(0, maxSlots ?? candidates.length).map((candidate, index) => ({
    id: `slot-${index}`,
    fecha: candidate.fecha,
    horaInicio: candidate.horaInicio,
    horaFin: candidate.horaFin,
    tipo: 'regular' as const,
    canchaId: candidate.canchaId,
  }))
}

export function migrateDivisionScheduleState(persisted: unknown) {
  const state = (persisted && typeof persisted === 'object' ? persisted : {}) as Partial<DivisionScheduleState>
  const schedules = Object.fromEntries(Object.entries(state.schedules ?? {}).map(([divisionId, schedule]) => {
    const sanitizedSlots = Array.isArray(schedule.slots) ? schedule.slots.map((slot) => ({
      ...slot,
      canchaId: typeof slot.canchaId === 'string' && slot.canchaId ? slot.canchaId : undefined,
    })) : []
    const playoffMode = schedule.playoffMode === true || sanitizedSlots.some((slot) => slot.tipo === 'eliminatoria')
    return [divisionId, {
      ...schedule,
      playoffMode,
      slots: playoffMode ? normalizePlayoffSlotTypes(sanitizedSlots) : sanitizedSlots,
      plantilla: Array.isArray(schedule.plantilla) ? schedule.plantilla.map((slot) => ({
        ...slot,
        canchaId: typeof slot.canchaId === 'string' && slot.canchaId ? slot.canchaId : undefined,
      })) : undefined,
    }]
  }))
  return { ...state, schedules }
}

export const useDivisionScheduleStore = create<DivisionScheduleState>()(
  persist(
    (set, get) => ({
  schedules: {},
  habilitados: {},
  programacionGuardada: {},
  hasUnsaved: false,

  selectWeek: (divisionId, weekChoice) => set((s) => ({
    schedules: { ...s.schedules, [divisionId]: { ...(s.schedules[divisionId] ?? { divisionId, slots: [] }), weekChoice } },
  })),
  applyWeek: (draft) => set((s) => ({
    schedules: { ...s.schedules, [draft.divisionId]: draft },
    programacionGuardada: { ...s.programacionGuardada, [draft.divisionId]: false },
  })),

  initSchedule: (divisionId, diasPartido, horarioPartido, duracionPartido, descanso, refDate, maxSlots, habilitados, courtIds = [], options) => {
    const courtSchedules = options?.courtSchedules
    const initialDate = options?.initialDate
    refDate = refDate ?? scheduleReferenceDate(undefined, initialDate, diasPartido, courtSchedules)
    // Serialized so the "same config" guard below can spot a per-court change.
    const courtSchedulesSnapshot = courtSchedules && courtSchedules.size > 0
      ? JSON.stringify([...courtSchedules.entries()].sort((a, b) => a[0].localeCompare(b[0])))
      : undefined
    let existing = get().schedules[divisionId]
    const retainedEliminatoriaSlots = existing?.slots.filter((slot) => slot.tipo === 'eliminatoria' && isValidDateStr(slot.fecha)) ?? []

    // Repair corrupted NaN dates from previous ISO-timestamp parsing bug
    if (existing) {
      const hasCorruptedSlots = existing.slots.some(s => !isValidDateStr(s.fecha))
      const hasCorruptedRefDate = existing.refDate !== undefined && !isValidDateStr(existing.refDate)
      if (hasCorruptedSlots || hasCorruptedRefDate) {
        existing = {
          divisionId,
          slots: [],
          refDate: undefined,
          plantilla: undefined,
          horarioSnapshot: undefined,
          diasSnapshot: undefined,
          duracionSnapshot: undefined,
          descansoSnapshot: undefined,
          descansoEquipoId: undefined,
        }
      }
    }

    if (existing?.slots.some((slot) => !isTimeSlotWithinRanges(horarioPartido, slot.horaInicio, slot.horaFin))) {
      const repairedTimes = generateSlots(
        diasPartido,
        horarioPartido,
        duracionPartido,
        descanso,
        refDate ?? existing.refDate,
        existing.slots.length,
        courtIds,
        courtSchedules,
        initialDate,
      )
      existing = {
        ...existing,
        plantilla: undefined,
        slots: repairedTimes.map((time, index) => ({
          ...existing!.slots[index],
          fecha: time.fecha,
          horaInicio: time.horaInicio,
          horaFin: time.horaFin,
          canchaId: time.canchaId ?? existing!.slots[index].canchaId,
        })),
      }
    }

    const currentEliminatoriaSlots = existing?.slots.filter((slot) => slot.tipo === 'eliminatoria') ?? []
    const eliminatoriaSlots = currentEliminatoriaSlots.length > 0 ? currentEliminatoriaSlots : retainedEliminatoriaSlots

    if (existing && existing.initialDateSnapshot === initialDate && existing.slotDistributionVersion === SLOT_DISTRIBUTION_VERSION && existing.horarioSnapshot === horarioPartido && existing.diasSnapshot === diasPartido && existing.duracionSnapshot === duracionPartido && existing.descansoSnapshot === descanso && existing.courtSchedulesSnapshot === courtSchedulesSnapshot) {
      const weekMonday = weekMondayFor(refDate, diasPartido, courtSchedules)
      const minimumDate = initialDate ?? (refDate && isValidDateStr(refDate) ? undefined : tomorrowDate())

      const migratedPlantilla = existing.plantilla && existing.plantilla.length > 0
        ? existing.plantilla.map((sl) => {
            const old = sl as any
            return {
              diaSemana: old.diaSemana ?? (old.fecha ? getDayOfWeek(old.fecha) : 0),
              horaInicio: sl.horaInicio,
              horaFin: sl.horaFin,
              tipo: sl.tipo,
              canchaId: typeof old.canchaId === 'string' ? old.canchaId : undefined,
            } as PlantillaSlot
          })
        : undefined
      const rawTemplate = migratedPlantilla ?? existing.slots.filter((s) => s.tipo !== 'eliminatoria').map((s) => ({
          diaSemana: getDayOfWeek(s.fecha),
          horaInicio: s.horaInicio,
          horaFin: s.horaFin,
          tipo: s.tipo,
          canchaId: s.canchaId,
        }))
      const templateCount = Math.min(rawTemplate.length, maxSlots ?? Infinity)
      const templateSlots = rawTemplate.slice(0, templateCount)
      const existingNonEliminatoriaSlots = existing.slots.filter((slot) => slot.tipo !== 'eliminatoria')

      const shifted: TimeSlotConfig[] = templateSlots.map((sl, idx) => {
        const d = new Date(weekMonday)
        const offset = sl.diaSemana === 0 ? 6 : sl.diaSemana - 1
        d.setDate(d.getDate() + offset)
        const existingSlot = existingNonEliminatoriaSlots[idx]
        return {
          id: existingSlot?.id ?? `slot-${idx}`,
          fecha: formatDate(d),
          horaInicio: sl.horaInicio,
          horaFin: sl.horaFin,
          tipo: sl.tipo ?? 'regular',
          equipoLocalId: existingSlot?.equipoLocalId,
          equipoVisitanteId: existingSlot?.equipoVisitanteId,
          canchaId: courtIds.includes(sl.canchaId ?? '') ? sl.canchaId : courtIds.includes(existingSlot?.canchaId ?? '') ? existingSlot?.canchaId : undefined,
        }
      }).filter((slot) => !minimumDate || slot.fecha >= minimumDate)

      // Keep all team assignments regardless of habilitados; UI filters visibility
      const slotsWithHabilitados = shifted

      let slots: TimeSlotConfig[]

      if (slotsWithHabilitados.length >= (maxSlots ?? Infinity)) {
        slots = [...slotsWithHabilitados.slice(0, maxSlots ?? Infinity), ...eliminatoriaSlots]
      } else {
        const needed = (maxSlots ?? 0) - slotsWithHabilitados.length
        const occupied = new Set(slotsWithHabilitados.map(slotOccupancyKey))

        const maxN = [...existing.slots, ...slotsWithHabilitados].reduce((m, sl) => {
          const n = parseInt(sl.id.replace('slot-', '').replace('extra-', ''), 10)
          return isNaN(n) ? m : Math.max(m, n)
        }, 0)
        let idCounter = maxN + 1
        const usedIds = new Set([...existing.slots, ...slotsWithHabilitados].map((slot) => slot.id))

        // Los huecos que faltan salen de la misma grilla que la generación inicial, así el
        // relleno nunca inventa un slot en una cancha donde la división no juega.
        const newSlots: TimeSlotConfig[] = []
        const candidates = buildSlotCandidates(courtSchedules, diasPartido, horarioPartido, duracionPartido, descanso, weekMonday, courtIds, minimumDate)

        for (const candidate of candidates) {
          if (newSlots.length >= needed) break
          const key = slotOccupancyKey(candidate)
          if (occupied.has(key)) continue
          occupied.add(key)
          while (usedIds.has(`slot-${idCounter}`)) idCounter++
          const id = `slot-${idCounter}`
          usedIds.add(id)
          newSlots.push({
            id,
            fecha: candidate.fecha,
            horaInicio: candidate.horaInicio,
            horaFin: candidate.horaFin,
            tipo: existing?.playoffMode ? 'amistoso' : 'regular',
            canchaId: candidate.canchaId,
          })
          idCounter++
        }

        slots = [...slotsWithHabilitados, ...newSlots, ...eliminatoriaSlots]
      }

      if (existing?.playoffMode) slots = normalizePlayoffSlotTypes(slots)

      const nextSchedule: DivisionSchedule = { divisionId, slots, plantilla: migratedPlantilla, refDate: formatDate(weekMonday), horarioSnapshot: horarioPartido, diasSnapshot: diasPartido, duracionSnapshot: duracionPartido, descansoSnapshot: descanso, descansoEquipoId: existing?.descansoEquipoId, playoffMode: existing?.playoffMode ?? false, courtSchedulesSnapshot, slotDistributionVersion: SLOT_DISTRIBUTION_VERSION }
      nextSchedule.initialDateSnapshot = initialDate
      nextSchedule.slots = ensureUniqueSlotIds(nextSchedule.slots)
      set((s) => ({ schedules: { ...s.schedules, [divisionId]: nextSchedule }, hasUnsaved: false, programacionGuardada: { ...s.programacionGuardada, [divisionId]: false } }))
      return
    }

     const newSlots = generateSlots(diasPartido, horarioPartido, duracionPartido, descanso, refDate, maxSlots, courtIds, courtSchedules, initialDate)
    if (existing) {
      for (let i = 0; i < newSlots.length && i < existing.slots.length; i++) {
        newSlots[i].equipoLocalId = existing.slots[i].equipoLocalId
        newSlots[i].equipoVisitanteId = existing.slots[i].equipoVisitanteId
        newSlots[i].tipo = existing.slots[i].tipo
        if (courtIds.includes(existing.slots[i].canchaId ?? '')) newSlots[i].canchaId = existing.slots[i].canchaId
      }
      if (existing.playoffMode) newSlots.splice(0, newSlots.length, ...normalizePlayoffSlotTypes(newSlots))
    }
    const slots = [...newSlots, ...eliminatoriaSlots]
    const firstFecha = newSlots.length > 0 ? newSlots[0].fecha : undefined
    const refDateForStore = firstFecha && isValidDateStr(firstFecha)
      ? formatDate(getMondayOfThisWeek(localDateFromString(firstFecha)))
      : refDate && isValidDateStr(refDate)
        ? formatDate(getMondayOfThisWeek(localDateFromString(refDate)))
        : existing?.refDate
    const nextSchedule: DivisionSchedule = { divisionId, slots, plantilla: undefined, refDate: refDateForStore, horarioSnapshot: horarioPartido, diasSnapshot: diasPartido, duracionSnapshot: duracionPartido, descansoSnapshot: descanso, descansoEquipoId: existing?.descansoEquipoId, playoffMode: existing?.playoffMode ?? false, courtSchedulesSnapshot, slotDistributionVersion: SLOT_DISTRIBUTION_VERSION }
    nextSchedule.initialDateSnapshot = initialDate
    nextSchedule.slots = ensureUniqueSlotIds(nextSchedule.slots)
    set((s) => ({ schedules: { ...s.schedules, [divisionId]: nextSchedule }, hasUnsaved: false, programacionGuardada: { ...s.programacionGuardada, [divisionId]: false } }))
  },

  getSchedule: (divisionId) => {
    return get().schedules[divisionId]
  },

  setSlotTeams: (divisionId, slotId, localId, visitanteId) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      let changed = false
      const slots = schedule.slots.map((sl) => {
        if (sl.id !== slotId) return sl
        if (sl.equipoLocalId === localId && sl.equipoVisitanteId === visitanteId) return sl
        changed = true
        return { ...sl, equipoLocalId: localId, equipoVisitanteId: visitanteId }
      })
      if (!changed) return s
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  setSlotTipo: (divisionId, slotId, tipo) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      if (schedule.playoffMode && (tipo === 'regular' || tipo === 'complemento')) return s
      let changed = false
      const slots = schedule.slots.map((sl) => {
        if (sl.id !== slotId) return sl
        if (sl.tipo === tipo) return sl
        changed = true
        return { ...sl, tipo }
      })
      if (!changed) return s
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots, plantilla: undefined, ...(tipo === 'complemento' ? { descansoEquipoId: undefined } : {}) } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  setSlotCancha: (divisionId, slotId, canchaId, time) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      // `time` lets the caller re-seat the slot when its hour is taken on the target court.
      const slots = schedule.slots.map((sl) =>
        sl.id === slotId ? { ...sl, canchaId, ...(time ?? {}) } : sl
      )
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots, plantilla: undefined } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  setAllSlotsCancha: (divisionId, canchaId) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      const slots: TimeSlotConfig[] = schedule.slots.map((sl) => ({ ...sl, canchaId }))
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots, plantilla: undefined } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  setSlotPartido: (divisionId, slotId, data) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      const slots = schedule.slots.map((sl) =>
        sl.id === slotId ? { ...sl, ...data } : sl
      )
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  setScheduleTipoSlots: (divisionId, newSlots) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      const normalized = newSlots.map((sl) =>
        sl.tipo === 'eliminatoria' && sl.partidoId ? { ...sl, id: `elim-${sl.partidoId}` } : sl
      )
      // Remove existing eliminatoria slots before adding normalized ones
      const noElim = schedule.slots.filter((sl) => sl.tipo !== 'eliminatoria')
      const regulars = noElim.filter((sl) => !sl.tipo || sl.tipo === 'regular')
      const other = noElim.filter((sl) => sl.tipo && sl.tipo !== 'regular')
      const keepRegular = Math.max(0, regulars.length - normalized.length)
      const replacedRegulars = regulars.slice(keepRegular)
      const replacementSlots = normalized.map((sl, index) => {
        const replaced = replacedRegulars[index]
        if (!replaced) return sl
        return {
          ...sl,
          fecha: replaced.fecha,
          horaInicio: replaced.horaInicio,
          horaFin: replaced.horaFin,
          canchaId: sl.canchaId ?? replaced.canchaId,
        }
      })
      const activatingPlayoffs = normalized.some((slot) => slot.tipo === 'eliminatoria')
      const mergedSlots = [...regulars.slice(0, keepRegular), ...other, ...replacementSlots]
      const slots = ensureUniqueSlotIds(activatingPlayoffs ? normalizePlayoffSlotTypes(mergedSlots) : mergedSlots)
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots, plantilla: undefined, playoffMode: activatingPlayoffs || schedule.playoffMode } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  replaceSlots: (divisionId, newSlots) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      let normalized = newSlots.map((sl) =>
        sl.tipo === 'eliminatoria' && sl.partidoId ? { ...sl, id: `elim-${sl.partidoId}` } : sl
      )
      if (schedule.playoffMode) normalized = normalizePlayoffSlotTypes(normalized)
      // Separate dedup namespaces: eliminatoria by partidoId, others by id
      const eliminatorias = normalized.filter((sl) => sl.tipo === 'eliminatoria')
      const others = normalized.filter((sl) => sl.tipo !== 'eliminatoria')
      const seenElim = new Set<string>()
      const dedupedElim = eliminatorias.filter((sl) => {
        if (!sl.partidoId || seenElim.has(sl.partidoId)) return false
        seenElim.add(sl.partidoId)
        return true
      })
      const seenOther = new Set<string>()
      const dedupedOthers = others.filter((sl) => {
        if (seenOther.has(sl.id)) return false
        seenOther.add(sl.id)
        return true
      })
      const deduped = ensureUniqueSlotIds([...dedupedOthers, ...dedupedElim])
      if (deduped.length === schedule.slots.length && deduped.every((d, i) => {
        const o = schedule.slots[i]
        return d.id === o.id && d.fecha === o.fecha && d.horaInicio === o.horaInicio && d.horaFin === o.horaFin && d.equipoLocalId === o.equipoLocalId && d.equipoVisitanteId === o.equipoVisitanteId && d.tipo === o.tipo && d.canchaId === o.canchaId && d.partidoId === o.partidoId && d.rondaNombre === o.rondaNombre
      })) return s
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots: deduped } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  clearEliminatoriaSlots: (divisionId, partidoIds) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      const selectedIds = partidoIds ? new Set(partidoIds) : null
      const shouldRemove = (slot: TimeSlotConfig) => slot.tipo === 'eliminatoria'
        && (!selectedIds || (!!slot.partidoId && selectedIds.has(slot.partidoId)))
      if (!schedule.slots.some(shouldRemove)) return s
      const slots = schedule.slots.filter((slot) => !shouldRemove(slot))
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  clearExtraSlots: (divisionId) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      const slots = schedule.slots.filter((sl) => sl.tipo !== 'amistoso' && sl.tipo !== 'complemento')
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots } },
      }
    })
  },

  clearScheduleTeams: (divisionId) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      return {
        schedules: {
          ...s.schedules,
          [divisionId]: {
            ...schedule,
            slots: schedule.slots.map((sl) =>
              sl.tipo !== 'eliminatoria'
                ? { ...sl, equipoLocalId: undefined, equipoVisitanteId: undefined, partidoId: undefined, rondaNombre: undefined, llave: undefined }
                : sl
            ),
            descansoEquipoId: undefined,
          }
        },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  resetSchedule: (divisionId) => {
    set((s) => {
      const nuevo = {
        divisionId,
        slots: [],
        plantilla: undefined,
        refDate: undefined,
        horarioSnapshot: undefined,
        diasSnapshot: undefined,
        duracionSnapshot: undefined,
        descansoSnapshot: undefined,
        descansoEquipoId: undefined,
      }
      return {
        schedules: { ...s.schedules, [divisionId]: nuevo },
        habilitados: { ...s.habilitados, [divisionId]: [] },
        hasUnsaved: false,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  setPlayoffMode: (divisionId, active) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      if (active) {
        let slots = normalizePlayoffSlotTypes(schedule.slots)
        if (schedule.playoffMode && slots.every((slot, index) => slot === schedule.slots[index])) return s
        slots = ensureUniqueSlotIds(slots)
        return {
          schedules: { ...s.schedules, [divisionId]: { ...schedule, slots, playoffMode: true } },
          hasUnsaved: true,
          programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
        }
      }

      if (!schedule.playoffMode) return s

      let slots: TimeSlotConfig[] = schedule.slots.map((sl) => {
        if (sl.prePlayoffTipo) {
          const { prePlayoffTipo, ...rest } = sl
          return { ...rest, tipo: prePlayoffTipo }
        }
        // Compatibility for schedules persisted before prePlayoffTipo existed.
        if (sl.tipo === 'amistoso' && isSlotAuto(sl)) return { ...sl, tipo: 'regular' }
        return sl
      })

      const targetRegularSlots = Math.floor((s.habilitados[divisionId]?.length ?? 0) / 2)
      let regularCount = slots.filter((sl) => (sl.tipo ?? 'regular') === 'regular').length
      if (regularCount < targetRegularSlots && schedule.diasSnapshot && schedule.horarioSnapshot && schedule.duracionSnapshot) {
        const generated = generateSlots(
          schedule.diasSnapshot,
          schedule.horarioSnapshot,
          schedule.duracionSnapshot,
          schedule.descansoSnapshot ?? 0,
          schedule.refDate,
        )
        const occupied = new Set(slots.map((sl) => `${sl.fecha}-${sl.horaInicio}-${sl.horaFin}`))
        const ids = new Set(slots.map((sl) => sl.id))
        let restoredId = 0
        for (const candidate of generated) {
          if (regularCount >= targetRegularSlots) break
          const key = `${candidate.fecha}-${candidate.horaInicio}-${candidate.horaFin}`
          if (occupied.has(key)) continue
          while (ids.has(`slot-restored-${restoredId}`)) restoredId++
          const restored = { ...candidate, id: `slot-restored-${restoredId++}`, tipo: 'regular' as const }
          slots.push(restored)
          ids.add(restored.id)
          occupied.add(key)
          regularCount++
        }
      }
      slots = ensureUniqueSlotIds(slots)
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots, playoffMode: false } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  setDescansoEquipoId: (divisionId, equipoId) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, descansoEquipoId: equipoId } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  clearSlot: (divisionId, slotId) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      const target = schedule.slots.find((sl) => sl.id === slotId)
      if (!target || target.tipo === 'eliminatoria') return s
      let changed = false
      const slots = schedule.slots.map((sl) => {
        if (sl.id !== slotId) return sl
        if (!sl.equipoLocalId && !sl.equipoVisitanteId) return sl
        changed = true
        return { ...sl, equipoLocalId: undefined, equipoVisitanteId: undefined }
      })
      if (!changed) return s
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  addSlot: (divisionId, tipo, canchaId, options) => {
    const schedule = get().schedules[divisionId]
    if (!schedule) return { slot: null, reason: 'SIN_CONFIGURACION' }
    if (schedule.playoffMode && (tipo === 'regular' || tipo === 'complemento')) return { slot: null, reason: 'NO_PERMITIDO' }

    let diasStr = schedule.diasSnapshot ?? ''
    let horarioStr = schedule.horarioSnapshot ?? ''
    let duracion = schedule.duracionSnapshot
    let descanso = schedule.descansoSnapshot ?? 0

    if (schedule.slots.length > 0) {
      const hourMins = schedule.slots.map(s => timeToMinutes(s.horaInicio)).filter(m => !isNaN(m))
      const hourMaxs = schedule.slots.map(s => timeToMinutes(s.horaFin)).filter(m => !isNaN(m))
      if (!horarioStr && hourMins.length > 0 && hourMaxs.length > 0) {
        horarioStr = `${minutesToTime(Math.min(...hourMins))} - ${minutesToTime(Math.max(...hourMaxs))}`
      }
      if (!duracion && hourMins.length > 0 && hourMaxs.length > 0) {
        const diffs = hourMins.map((_, i) => hourMaxs[i] - hourMins[i]).filter(d => d > 0)
        duracion = diffs.length > 0 ? Math.min(...diffs) : 60
      }
      if (!diasStr) {
        const days = [...new Set(schedule.slots.map(s => {
          const [y, m, d] = s.fecha.split('-').map(Number)
          return new Date(y, m - 1, d).getDay()
        }))].sort()
        if (days.length > 0) {
          const names = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab']
          diasStr = days.map(d => names[d]).join(', ')
        }
      }
    }

    if (parseDiasPartido(diasStr).length === 0 || !horarioStr || !duracion) {
      return { slot: null, reason: 'SIN_CONFIGURACION' }
    }

    const weekMonday = weekMondayFor(schedule.refDate, schedule.diasSnapshot, options?.courtSchedules)

    // Court is the strongest preference: exhaust every day of the preferred court
    // before considering another court. Ordering is court → day → time.
    const candidateCourts: (string | undefined)[] = []
    const seenCourts = new Set<string>()
    for (const court of [canchaId, ...(options?.courtOrder ?? [])]) {
      const key = court ?? '__none__'
      if (seenCourts.has(key)) continue
      seenCourts.add(key)
      candidateCourts.push(court)
    }

    // Los slots recortados por `getActiveSlots` siguen en la store y bloquearían celdas que el
    // usuario no ve, así que la pantalla pasa aquí lo que realmente muestra.
    const occupancy = options?.occupancy ?? schedule.slots
    // Un hueco propio que solo frenó `isCourtBlocked` significa que lo tomó otra división: es
    // una causa distinta de "la semana ya está llena" y merece otro mensaje.
    let blockedByOtherDivision = false
    let found: SlotCandidate | null = null

    for (const court of candidateCourts) {
      const config = (court ? options?.courtSchedules?.get(court) : undefined)
        ?? { diasPartido: diasStr, horarioPartido: horarioStr }
      // Cada cancha se recorre con **su** grilla, en orden (fecha, hora). El barrido externo por
      // cancha mantiene la preferencia: agotar la cancha preferida antes de pasar a la siguiente.
      const candidates = buildSlotCandidates(
        undefined,
        config.diasPartido,
        config.horarioPartido,
        duracion,
        descanso,
        weekMonday,
        court ? [court] : [],
        schedule.minimumDate ?? schedule.initialDateSnapshot,
      )

      for (const candidate of candidates) {
        if (isTimeOccupied(candidate, '', occupancy, candidate.fecha, court)) continue
        if (options?.isCourtBlocked?.(court, candidate.fecha, candidate.horaInicio, candidate.horaFin)) {
          blockedByOtherDivision = true
          continue
        }
        found = candidate
        break
      }
      if (found) break
    }

    if (!found) {
      return { slot: null, reason: blockedByOtherDivision ? 'CANCHAS_OCUPADAS' : 'SEMANA_LLENA' }
    }

    const maxN = schedule.slots.reduce((m, sl) => {
      const n = parseInt(sl.id.replace('slot-', '').replace('extra-', ''), 10)
      return isNaN(n) ? m : Math.max(m, n)
    }, 0)

    const newSlot: TimeSlotConfig = {
      id: `extra-${maxN + 1}`,
      fecha: found.fecha,
      horaInicio: found.horaInicio,
      horaFin: found.horaFin,
      tipo: schedule.playoffMode && (tipo === 'regular' || tipo === 'complemento') ? 'amistoso' : tipo,
      canchaId: found.canchaId,
    }

    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots: [...schedule.slots, newSlot], plantilla: undefined, ...(tipo === 'complemento' ? { descansoEquipoId: undefined } : {}) } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })

    return { slot: newSlot, reason: null }
  },

  removeSlot: (divisionId, slotId) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      const slot = schedule.slots.find((sl) => sl.id === slotId)
      if (!slot || !canDeleteSlot(slot)) return s
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots: schedule.slots.filter((sl) => sl.id !== slotId), plantilla: undefined } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  setHabilitados: (divisionId, equipoIds) => {
    set((s) => {
      const currentSchedule = s.schedules[divisionId]
      const schedule = currentSchedule && (equipoIds.length % 2 === 0 || !currentSchedule.descansoEquipoId || !equipoIds.includes(currentSchedule.descansoEquipoId))
        ? { ...currentSchedule, descansoEquipoId: undefined }
        : currentSchedule
      if (schedule && !schedule.playoffMode && equipoIds.length > 0 && equipoIds.length % 2 !== 0 && schedule.plantilla) {
        const needsRestore = schedule.slots.some((sl, i) => {
          const tmpl = schedule.plantilla![i]
          return tmpl && tmpl.tipo === 'complemento' && (sl.tipo ?? 'regular') !== 'complemento'
        })
        if (needsRestore) {
          const slots = schedule.slots.map((sl, i) => {
            const tmpl = schedule.plantilla![i]
            if (tmpl && tmpl.tipo === 'complemento') {
              return { ...sl, tipo: 'complemento' as const }
            }
            return sl
          })
          return {
            habilitados: { ...s.habilitados, [divisionId]: equipoIds },
            schedules: { ...s.schedules, [divisionId]: { ...schedule, slots } },
            programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
          }
        }
      }
      return {
        habilitados: { ...s.habilitados, [divisionId]: equipoIds },
        ...(schedule && schedule !== currentSchedule ? { schedules: { ...s.schedules, [divisionId]: schedule } } : {}),
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
  },

  replaceEquipoId: (divisionId, oldId, newId) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      const replace = (id: string | undefined) => id === oldId ? newId : id
      const habilitados = [...new Set((s.habilitados[divisionId] ?? []).map((id) => replace(id)!))]
      return {
        habilitados: { ...s.habilitados, [divisionId]: habilitados },
        ...(schedule ? {
          schedules: {
            ...s.schedules,
            [divisionId]: {
              ...schedule,
              slots: schedule.slots.map((slot) => ({
                ...slot,
                equipoLocalId: replace(slot.equipoLocalId),
                equipoVisitanteId: replace(slot.equipoVisitanteId),
              })),
              descansoEquipoId: replace(schedule.descansoEquipoId),
            },
          },
        } : {}),
      }
    })
  },

  guardarProgramacion: (divisionId) => {
    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return { programacionGuardada: { ...s.programacionGuardada, [divisionId]: true }, hasUnsaved: false }
      return {
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: true },
        hasUnsaved: false,
        schedules: {
          ...s.schedules,
          [divisionId]: {
            ...schedule,
            plantilla: schedule.slots
              .filter((sl) => sl.tipo !== 'eliminatoria')
              .map((sl) => ({
                diaSemana: getDayOfWeek(sl.fecha),
                horaInicio: sl.horaInicio,
                horaFin: sl.horaFin,
                tipo: sl.tipo,
                canchaId: sl.canchaId,
              })),
          },
        },
      }
    })
  },

  syncSchedule: (divisionId, lastJornadaFechaInicio, options) => {
    const schedule = get().schedules[divisionId]
    if (!schedule) return

    const weekMonday = weekMondayFor(
      scheduleReferenceDate(lastJornadaFechaInicio, options?.initialDate, schedule.diasSnapshot),
      schedule.diasSnapshot,
    )

    // Sin fase de liga no hay plantilla que repetir: las fechas del cuadro son concretas y se
    // quedan donde están. El ancla de la semana y las banderas sí se actualizan igual.
    const slots = options?.faseLiga === false ? schedule.slots : schedule.slots.map((sl) => {
      if (!isValidDateStr(sl.fecha)) return sl
      const oldDate = localDateFromString(sl.fecha)
      const dayOfWeek = oldDate.getDay()
      const offset = dayOfWeek === 0 ? 6 : dayOfWeek - 1
      const newDate = new Date(weekMonday)
      newDate.setDate(newDate.getDate() + offset)
      return { ...sl, fecha: formatDate(newDate) }
    }).filter((slot) => !!lastJornadaFechaInicio || slot.tipo === 'eliminatoria' || slot.fecha >= (options?.initialDate ?? tomorrowDate()))

    set((s) => ({
      schedules: {
        ...s.schedules,
        [divisionId]: {
          ...schedule,
          slots,
          refDate: formatDate(weekMonday),
          weekChoice: undefined,
          minimumDate: undefined,
          initialDateSnapshot: lastJornadaFechaInicio ? undefined : options?.initialDate,
          descansoEquipoId: undefined,
        },
      },
      hasUnsaved: false,
      programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
    }))
  },

  advanceSchedule: (divisionId, lastJornadaFechaInicio, options) => {
    get().syncSchedule(divisionId, lastJornadaFechaInicio, options)
  },

  rewindSchedule: (divisionId) => {
    const schedule = get().schedules[divisionId]
    if (!schedule || schedule.slots.length === 0) return

    const slots = schedule.slots.map((sl) => {
      if (!isValidDateStr(sl.fecha)) return sl
      const oldDate = localDateFromString(sl.fecha)
      oldDate.setDate(oldDate.getDate() - 7)
      return { ...sl, fecha: formatDate(oldDate) }
    })
    const prevMonday = schedule.refDate && isValidDateStr(schedule.refDate)
      ? formatDate(new Date(localDateFromString(schedule.refDate).getTime() - 7 * 86400000))
      : undefined

    set((s) => ({
      schedules: {
        ...s.schedules,
        [divisionId]: {
          ...schedule,
          slots,
          refDate: prevMonday,
          descansoEquipoId: undefined,
        },
      },
      hasUnsaved: false,
      programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
    }))
  },

  moveSlotToTime: (divisionId, slotId, newHoraInicio, newHoraFin) => {
    const schedule = get().schedules[divisionId]
    if (!schedule) return false
    const slot = schedule.slots.find((sl) => sl.id === slotId)
    if (!slot) return false

    const conflicting = schedule.slots.find(
      (sl) => {
        if (sl.id === slotId || sl.fecha !== slot.fecha || sl.canchaId !== slot.canchaId) return false
        if (!sl.horaInicio || !sl.horaFin) return false
        const sStart = timeToMinutes(sl.horaInicio)
        const sEnd = timeToMinutes(sl.horaFin)
        const nStart = timeToMinutes(newHoraInicio)
        const nEnd = timeToMinutes(newHoraFin)
        return nStart < sEnd && nEnd > sStart
      },
    )

    set((s) => {
      const schedule = s.schedules[divisionId]
      if (!schedule) return s
      let slots: TimeSlotConfig[]
      if (conflicting) {
        slots = schedule.slots.map((sl) => {
          if (sl.id === slotId) return { ...sl, horaInicio: newHoraInicio, horaFin: newHoraFin }
          if (sl.id === conflicting.id) return { ...sl, horaInicio: slot.horaInicio, horaFin: slot.horaFin }
          return sl
        })
      } else {
        slots = schedule.slots.map((sl) =>
          sl.id === slotId ? { ...sl, horaInicio: newHoraInicio, horaFin: newHoraFin } : sl
        )
      }
      return {
        schedules: { ...s.schedules, [divisionId]: { ...schedule, slots, plantilla: undefined } },
        hasUnsaved: true,
        programacionGuardada: { ...s.programacionGuardada, [divisionId]: false },
      }
    })
    return true
  },
}),
    {
      name: "division-schedule-store",
      storage: createJSONStorage(() => AsyncStorage),
      version: 4,
      migrate: migrateDivisionScheduleState,
      partialize: (state) => ({ habilitados: state.habilitados, schedules: state.schedules, programacionGuardada: state.programacionGuardada }),
    },
  ),
)
