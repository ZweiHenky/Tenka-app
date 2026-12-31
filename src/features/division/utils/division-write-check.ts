import type { CourtScheduleRow, CreateDivisionInput, Division, DivisionPrizeInput, DivisionPrize } from "@/domain/interfaces/league"

/**
 * Campos escalares que la comparación revisa uno a uno.
 *
 * **Al agregar un campo nuevo a `CreateDivisionInput` hay que agregarlo aquí.** Si no, una escritura
 * ambigua de ese campo —un corte de red justo al guardar— se daría por confirmada sin haberla
 * comprobado. Pasó con `minPartidosEliminatoria`: se agregó al payload y no a esta lista.
 *
 * `fechaInicio` y `horariosPorCancha` quedan fuera a propósito: no se comparan con `===`.
 */
const CAMPOS_ESCALARES: (keyof CreateDivisionInput)[] = [
  "nombre", "maxEquipos", "arbitraje", "diasPartido", "horarioPartido", "duracionPartido", "descanso",
  "estadoLigaId", "categoriaId", "tipoId", "tipoCompetenciaId",
  "registrarParticipaciones", "registrarGoleo", "registrarTarjetas", "usarPenalesEnEmpates", "minPartidosEliminatoria",
]

/** Orden y forma estables, para que dos configuraciones equivalentes se comparen iguales. */
const canonical = (rows: CourtScheduleRow[] | undefined) => JSON.stringify(
  [...(rows ?? [])]
    .map((row) => ({ canchaId: row.canchaId, diasPartido: row.diasPartido, horarioPartido: row.horarioPartido }))
    .sort((a, b) => a.canchaId.localeCompare(b.canchaId)),
)

/** Compara contenido, no IDs ni la representación decimal usada por Prisma. */
function canonicalPrizes(rows: (DivisionPrizeInput | DivisionPrize)[] | undefined): string {
  return JSON.stringify((rows ?? []).map((prize) => ({
    tipo: prize.tipo, posicion: prize.posicion, titulo: prize.titulo.trim(),
    monto: prize.monto == null ? null : Number(prize.monto), descripcion: prize.descripcion?.trim() || null,
  })).sort((a, b) => a.tipo.localeCompare(b.tipo) || a.posicion - b.posicion))
}

/**
 * ¿La división que devuelve el servidor ya trae lo que intentamos guardar?
 * Solo se miran los campos enviados para recuperar una respuesta de guardado perdida.
 */
export function divisionWriteCommitted(
  data: Partial<CreateDivisionInput>,
  division: Division,
): boolean {
  const escalaresCoinciden = CAMPOS_ESCALARES.every(
    (campo) => data[campo] === undefined || division[campo as keyof Division] === data[campo],
  )
  // La fecha vuelve como instante ISO, así que se compara por prefijo y no con `===`.
  const fechaCoincide = data.fechaInicio === undefined
    || (data.fechaInicio === null ? division.fechaInicio === null : division.fechaInicio?.startsWith(data.fechaInicio) === true)
  // Un arreglo con `===` siempre diría "distinto"; omitirlo daría por guardado un cambio de
  // horarios por cancha que quizá no llegó.
  const canchasCoinciden = data.horariosPorCancha === undefined
    || canonical(data.horariosPorCancha) === canonical(division.canchaHorarios)

  const premiosCoinciden = data.premios === undefined
    || (division.premios !== undefined && canonicalPrizes(data.premios) === canonicalPrizes(division.premios))
  return escalaresCoinciden && fechaCoincide && canchasCoinciden && premiosCoinciden
}
