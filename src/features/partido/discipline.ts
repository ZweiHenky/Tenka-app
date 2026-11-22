import type { ParticipacionInput, PartidoParticipacion, ScoreSide } from './scoring'

export interface TarjetaInput {
  ladoMarcador: ScoreSide
  jugadorId: string
  amarillas: number
  rojaDirecta: boolean
}

export interface Suspension {
  jugadorId: string
  jugadorNombre: string
  equipoId: string
  equipoNombre: string
  dorsal: number | null
  partidoOrigenId: string
  fechaOrigen: string
  motivo: 'DOBLE_AMARILLA' | 'ROJA_DIRECTA'
}

export function tarjetasFromParticipaciones(rows: PartidoParticipacion[] = []): TarjetaInput[] {
  return rows.filter((row) => row.jugadorId && ((row.amarillas ?? 0) > 0 || row.rojaDirecta))
    .map((row) => ({ ladoMarcador: row.ladoMarcador, jugadorId: row.jugadorId!, amarillas: row.amarillas ?? 0, rojaDirecta: row.rojaDirecta ?? false }))
}

export function tarjetasDeParticipantes(tarjetas: TarjetaInput[], participaciones: ParticipacionInput[]): TarjetaInput[] {
  const keys = new Set(participaciones.map((row) => `${row.ladoMarcador}:${row.jugadorId}`))
  return tarjetas.filter((row) => keys.has(`${row.ladoMarcador}:${row.jugadorId}`))
}

export function tarjetaLabel(row: { amarillas?: number; rojaDirecta?: boolean }): string {
  if (row.amarillas === 2) return '2 amarillas · Expulsado por doble amarilla'
  if (row.rojaDirecta) return `${row.amarillas ? '1 amarilla · ' : ''}Roja directa · Expulsado`
  return row.amarillas ? '1 amarilla' : 'Sin tarjetas'
}

export function normalizedTarjetas(rows: TarjetaInput[]): string {
  return JSON.stringify(rows.filter((row) => row.amarillas > 0 || row.rojaDirecta)
    .map((row) => `${row.ladoMarcador}:${row.jugadorId}:${row.amarillas}:${row.rojaDirecta}`).sort())
}
