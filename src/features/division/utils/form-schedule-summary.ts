import type { LigaCanchaRef } from "@/domain/interfaces/league"
import { calculateTimeRangeCapacity, parseTimeRanges } from "@/shared/utils/time-range"
import { DIVISION_DAY_OPTIONS, getSelectedDivisionDays } from "./divisionDays"
import { divisionFormErrors, EMPTY_COURT_ENTRY, type DivisionFormState, type CourtFormEntry } from "./division-form"

export function courtScheduleSummary(entry: CourtFormEntry): string {
  if (!entry.juega) return "No juega en esta cancha"
  const days = new Set(getSelectedDivisionDays(entry.diasPartido))
  const labels = DIVISION_DAY_OPTIONS.filter(({ day }) => days.has(day)).map(({ label }) => label)
  if (!labels.length || !entry.horarioPartido) return "Horario por completar"
  return `${labels.join(", ")} · ${entry.horarioPartido}`
}

export function copyCourtSchedule(form: DivisionFormState, sourceId: string, targetId: string): DivisionFormState {
  const source = form.porCancha[sourceId]
  if (sourceId === targetId || !source?.juega || !source.diasPartido || !source.horarioPartido) return form
  return {
    ...form,
    porCancha: {
      ...form.porCancha,
      [targetId]: { ...(form.porCancha[targetId] ?? EMPTY_COURT_ENTRY), diasPartido: source.diasPartido, horarioPartido: source.horarioPartido },
    },
  }
}

/** Theoretical weekly capacity; backend reservations are checked when scheduling. */
export function formScheduleCapacity(form: DivisionFormState, canchas: LigaCanchaRef[], faseLiga: boolean) {
  const errors = divisionFormErrors(form, canchas)
  if (errors.duracionPartido || errors.descanso || errors.diasPartido || errors.horarioPartido || errors.porCancha || Object.keys(errors).some((key) => key.startsWith("cancha:"))) return null
  const activeCourts = canchas.filter((court) => court.activa)
  const schedules = form.mismoHorarioTodasLasCanchas
    ? Array.from({ length: Math.max(1, activeCourts.length) }, () => ({ diasPartido: form.diasPartido, horarioPartido: form.horarioPartido }))
    : activeCourts.filter((court) => form.porCancha[court.id]?.juega).map((court) => form.porCancha[court.id])
  if (!schedules.length) return null
  let weeklyMatches = 0
  for (const schedule of schedules) {
    const days = getSelectedDivisionDays(schedule.diasPartido).length
    if (!days) return null
    const dailyMatches = parseTimeRanges(schedule.horarioPartido).reduce((sum, range) => sum + calculateTimeRangeCapacity(range.start, range.end, Number(form.duracionPartido), Number(form.descanso)).matchCount, 0)
    weeklyMatches += days * dailyMatches
  }
  const matchesPerRound = faseLiga && !errors.maxEquipos ? Math.floor(Number(form.maxEquipos) / 2) : null
  return { weeklyMatches, matchesPerRound, insufficient: matchesPerRound !== null && weeklyMatches < matchesPerRound }
}
