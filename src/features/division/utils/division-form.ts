import type { CourtScheduleRow, CreateDivisionInput, Division, LigaCanchaRef } from "@/domain/interfaces/league"
import { calculateTimeRangeCapacity, parseTimeRanges, validateTimeRange } from "@/shared/utils/time-range"
import { EMPTY_MATCH_REGISTRATION, registrationPreferences, type MatchRegistrationSettings } from './match-registration'
import { isValidDateStr } from '@/shared/utils/civil-date'

/** Días y horario de la división en UNA cancha, tal como los edita el formulario. */
export interface CourtFormEntry {
  juega: boolean
  diasPartido: string
  horarioPartido: string
}

export const EMPTY_COURT_ENTRY: CourtFormEntry = { juega: false, diasPartido: "", horarioPartido: "" }

export interface DivisionFormState extends MatchRegistrationSettings {
  premios: PrizeFormEntry[]
  nombre: string
  fechaInicio: string
  maxEquipos: string
  arbitraje: string
  duracionPartido: string
  descanso: string
  categoriaId: string
  tipoId: string
  tipoCompetenciaId: string
  diasPartido: string
  horarioPartido: string
  usarPenalesEnEmpates: boolean
  /** Apagado = cada cancha define sus propios días y horario. */
  mismoHorarioTodasLasCanchas: boolean
  porCancha: Record<string, CourtFormEntry>
}

export const EMPTY_DIVISION_FORM: DivisionFormState = {
  ...EMPTY_MATCH_REGISTRATION,
  premios: [],
  nombre: "",
  fechaInicio: "",
  maxEquipos: "",
  arbitraje: "",
  duracionPartido: "",
  descanso: "",
  categoriaId: "",
  tipoId: "",
  tipoCompetenciaId: "",
  diasPartido: "",
  horarioPartido: "",
  usarPenalesEnEmpates: true,
  mismoHorarioTodasLasCanchas: true,
  porCancha: {},
}

function hasValidRanges(value: string): boolean {
  const ranges = parseTimeRanges(value)
  return ranges.length > 0 && ranges.every((r) => /^\d{2}:\d{2}$/.test(r.start) && /^\d{2}:\d{2}$/.test(r.end))
}

/** Estado inicial del formulario: desde la división al editar, o vacío al crear. */
export function hydrateDivisionForm(
  division: Division | null,
  canchas: LigaCanchaRef[],
): DivisionFormState {
  const porCancha = Object.fromEntries(canchas.map((court) => {
    const row = division?.canchaHorarios?.find((entry) => entry.canchaId === court.id)
    return [court.id, row
      ? { juega: true, diasPartido: row.diasPartido, horarioPartido: row.horarioPartido }
      : { ...EMPTY_COURT_ENTRY }]
  }))

  if (!division) return { ...EMPTY_DIVISION_FORM, porCancha }

  return {
    ...registrationPreferences(division),
    premios: (division.premios ?? []).map((prize) => ({
      tipo: prize.tipo, posicion: prize.posicion, titulo: prize.titulo,
      monto: prize.monto == null ? "" : String(prize.monto), descripcion: prize.descripcion ?? "",
    })),
    nombre: division.nombre,
    fechaInicio: division.fechaInicio?.split('T')[0] ?? "",
    maxEquipos: String(division.maxEquipos),
    arbitraje: String(division.arbitraje),
    duracionPartido: division.duracionPartido != null ? String(division.duracionPartido) : "",
    descanso: division.descanso != null ? String(division.descanso) : "",
    categoriaId: division.categoriaId,
    tipoId: division.tipoId,
    tipoCompetenciaId: division.tipoCompetenciaId,
    diasPartido: division.diasPartido || "",
    horarioPartido: division.horarioPartido || "",
    usarPenalesEnEmpates: division.usarPenalesEnEmpates !== false,
    // Que existan filas significa que la división se configuró cancha por cancha.
    mismoHorarioTodasLasCanchas: (division.canchaHorarios ?? []).length === 0,
    porCancha,
  }
}

/** Las canchas donde la división juega, en el formato que espera la API. */
export function perCourtRows(form: DivisionFormState): CourtScheduleRow[] {
  return Object.entries(form.porCancha)
    .filter(([, entry]) => entry.juega)
    .map(([canchaId, entry]) => ({
      canchaId,
      diasPartido: entry.diasPartido,
      horarioPartido: entry.horarioPartido,
    }))
}

export type DivisionFormErrors = Partial<Record<keyof DivisionFormState | `cancha:${string}`, string>>

/** Errores por campo para mostrar todas las correcciones pendientes al guardar. */
export function divisionFormErrors(form: DivisionFormState, canchas: LigaCanchaRef[]): DivisionFormErrors {
  const errors: DivisionFormErrors = {}
  if (form.fechaInicio && !isValidDateStr(form.fechaInicio)) errors.fechaInicio = "Selecciona una fecha de inicio válida"
  const prizeError = validatePrizes(form.premios)
  if (prizeError) errors.premios = prizeError
  if (!form.nombre.trim()) errors.nombre = "El nombre es obligatorio"
  const maxEquipos = Number(form.maxEquipos)
  if (!Number.isFinite(maxEquipos) || maxEquipos < 2 || maxEquipos !== Math.floor(maxEquipos)) {
    errors.maxEquipos = "Equipos debe ser un número entero mayor o igual a 2"
  }
  if (!form.categoriaId) errors.categoriaId = "Selecciona una categoría"
  if (!form.tipoId) errors.tipoId = "Selecciona un tipo"
  if (!form.tipoCompetenciaId) errors.tipoCompetenciaId = "Selecciona un tipo de competencia"

  const dur = form.duracionPartido
  if (!dur || !Number.isFinite(Number(dur)) || Number(dur) <= 0) {
    errors.duracionPartido = "Duración del partido es obligatoria y debe ser un número positivo"
  }
  const desc = form.descanso.trim()
  if (!desc || !Number.isFinite(Number(desc)) || Number(desc) < 0) errors.descanso = "Tiempo libre es obligatorio y debe ser un número no negativo"

  // Mismas reglas en ambos modos; solo cambia de dónde salen los días y las horas.
  const checkSchedule = (horario: string, label: string): string | null => {
    if (!hasValidRanges(horario)) return `Agrega al menos un rango de horario${label}`
    const ranges = parseTimeRanges(horario)
    for (let index = 0; index < ranges.length; index++) {
      const range = ranges[index]
      const rangeError = validateTimeRange(range.start, range.end, ranges, index)
      if (rangeError) return `${rangeError}${label}`
      if (!errors.duracionPartido && !errors.descanso) {
        const capacity = calculateTimeRangeCapacity(range.start, range.end, Number(dur), Number(desc))
        if (capacity.matchCount === 0) return `El rango ${range.start} - ${range.end} no alcanza para un partido completo${label}`
      }
    }
    return null
  }

  if (form.mismoHorarioTodasLasCanchas) {
    if (!form.diasPartido) errors.diasPartido = "Selecciona al menos un día de partido"
    const error = checkSchedule(form.horarioPartido, "")
    if (error) errors.horarioPartido = error
  } else {
    const rows = perCourtRows(form)
    if (rows.length === 0) errors.porCancha = "Activa al menos una cancha para esta división"
    for (const row of rows) {
      const nombre = canchas.find((court) => court.id === row.canchaId)?.nombre ?? "la cancha"
      const error = !row.diasPartido ? `Selecciona al menos un día de partido en ${nombre}` : checkSchedule(row.horarioPartido, ` en ${nombre}`)
      if (error) errors[`cancha:${row.canchaId}`] = error
    }
  }
  return errors
}

/** Primer error del formulario, o null si está listo para guardar. */
export function validateDivisionForm(form: DivisionFormState, canchas: LigaCanchaRef[]): string | null {
  return Object.values(divisionFormErrors(form, canchas))[0] ?? null
}

/**
 * Payload para crear o editar. Con horario compartido se mandan los escalares; por cancha, las
 * filas (el backend deriva el resumen). Al editar en modo compartido se manda un arreglo vacío
 * para borrar las filas que hubiera y volver a los escalares.
 */
export function buildDivisionPayload(
  form: DivisionFormState,
  { ligaId, isEdit }: { ligaId: string; isEdit: false },
): CreateDivisionInput
export function buildDivisionPayload(
  form: DivisionFormState,
  { ligaId, isEdit }: { ligaId: string; isEdit: boolean },
): Partial<CreateDivisionInput>
export function buildDivisionPayload(
  form: DivisionFormState,
  { ligaId, isEdit }: { ligaId: string; isEdit: boolean },
): Partial<CreateDivisionInput> {
  return {
    premios: form.premios.map((prize) => ({
      tipo: prize.tipo, posicion: prize.posicion, titulo: prize.titulo.trim(),
      monto: prize.monto.trim() ? Number(prize.monto.replace(",", ".")) : null,
      descripcion: prize.descripcion.trim() || null,
    })),
    nombre: form.nombre.trim(),
    fechaInicio: form.fechaInicio || null,
    maxEquipos: Number(form.maxEquipos),
    arbitraje: Number(form.arbitraje) || 0,
    duracionPartido: form.duracionPartido ? Number(form.duracionPartido) : undefined,
    descanso: form.descanso ? Number(form.descanso) : undefined,
    ...(form.mismoHorarioTodasLasCanchas
      ? {
          diasPartido: form.diasPartido,
          horarioPartido: form.horarioPartido,
          ...(isEdit ? { horariosPorCancha: [] } : {}),
        }
      : { horariosPorCancha: perCourtRows(form) }),
    ligaId,
    categoriaId: form.categoriaId,
    tipoId: form.tipoId,
    // El formato se fija al crear: mandarlo en edición permitiría cambiarlo desde un cliente
    // manipulado y dejar la división con datos de un formato que ya no aplica.
    ...(isEdit ? {} : { tipoCompetenciaId: form.tipoCompetenciaId }),
    usarPenalesEnEmpates: form.usarPenalesEnEmpates,
    registrarParticipaciones: form.registrarParticipaciones,
    registrarGoleo: form.registrarGoleo,
    registrarTarjetas: form.registrarTarjetas,
    minPartidosEliminatoria: form.minPartidosEliminatoria,
  }
}

export interface PrizeFormEntry {
  tipo: "POSICION" | "GOLEADOR"
  posicion: number
  titulo: string
  monto: string
  descripcion: string
}

export function prizeFieldErrors(prize: PrizeFormEntry): Partial<Record<keyof PrizeFormEntry, string>> {
  const errors: Partial<Record<keyof PrizeFormEntry, string>> = {}
  if (prize.tipo === "GOLEADOR" ? prize.posicion !== 0 : ![1, 2, 3].includes(prize.posicion)) errors.posicion = "Selecciona un lugar del 1 al 3"
  if (!prize.titulo.trim() || prize.titulo.trim().length > 120) errors.titulo = "Cada premio necesita un título de hasta 120 caracteres"
  if (prize.descripcion.trim().length > 1000) errors.descripcion = "La descripción de cada premio admite hasta 1000 caracteres"
  if (prize.monto.trim() && (!Number.isFinite(Number(prize.monto.replace(",", "."))) || Number(prize.monto.replace(",", ".")) < 0)) errors.monto = "El monto del premio debe ser un número no negativo"
  return errors
}

export function validatePrizes(prizes: PrizeFormEntry[]): string | null {
  if (prizes.length > 4 || prizes.filter((p) => p.tipo === "POSICION").length > 3) return "Puedes agregar hasta 3 premios por lugar y uno de goleador"
  const keys = prizes.map((p) => `${p.tipo}:${p.posicion}`)
  if (new Set(keys).size !== keys.length) return "No repitas lugares ni el premio de goleador"
  for (const prize of prizes) {
    const error = Object.values(prizeFieldErrors(prize))[0]
    if (error) return error
  }
  return null
}
