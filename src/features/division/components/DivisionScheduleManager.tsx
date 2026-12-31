import { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { AppState, View, Text, ScrollView, TouchableOpacity, ActivityIndicator } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Radius, Pad, Gap, usePalette, Fonts } from "@/constants/theme"
import { divisionApi } from "@/features/division/api/divisions"
import { useDivisionEquipos } from "@/features/division-equipo/hooks/useDivisionEquipo"
import TimeSlotCard from "@/features/division/components/TimeSlotCard"
import TeamPickerModal from "@/features/division/components/TeamPickerModal"
import TimePickerModal from "@/features/division/components/TimePickerModal"
import ErrorState from "@/shared/components/ErrorState"
import PullToRefresh from "@/shared/components/PullToRefresh"
import AppBottomSheetModal from "@/shared/components/AppBottomSheetModal"
import ConfirmationModal from "@/shared/components/ConfirmationModal"
import { useDivisionScheduleStore, buildSlotCandidates, canDeleteSlot, scheduleReferenceDate, ensureUniqueSlotIds, getActiveSlots, isSlotManual, localDateFromString, reconcilePlayoffSlots, slotOccupancyKey, SLOT_DISTRIBUTION_VERSION, weekMondayFor, type CourtScheduleConfig, type TimeSlotConfig } from "@/stores/divisionSchedule"
import { parseDiasPartido } from "@/shared/utils/parse-dias-partido"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { jornadaApi } from "@/features/jornada/api/jornadas"
import { useRondasPlayoff } from "@/features/ronda-playoff/hooks/useRondasPlayoff"
import { useToast } from "@/shared/components/Toast"
import { useCourtAvailability } from "@/features/court-availability/hooks/useCourtAvailability"
import { applyAutomaticCourtAssignments, isCourtOccupiedForSlot, planFromAvailability } from "@/features/court-availability/planner"
import { generateTimeSlots, isTimeSlotWithinRanges, type GeneratedTimeSlot } from "@/shared/utils/time-range"
import { availableTimesForDay, placementForDay, type DayPlacement } from "@/features/division/utils/slot-day-move"
import { timeForCourt } from "@/features/division/utils/slot-court-move"
import { equiposDisponiblesParaRegulares, exigeEquipoQueDescansa } from "@/features/division/utils/descanso"
import { equiposComprometidos, permiteRepetirEquipo } from "@/features/division/utils/slot-repeticion"
import { resolveCourtSchedules, scheduleForCourt, unionOfPlayDays } from "@/features/division/utils/division-schedule"
import { bracketCandidates, inheritedPlayoffCandidates, isSchedulablePlayoffMatch } from "@/features/division/utils/playoff-slot-inheritance"
import { addSlotFailureMessage, summarizeCourtConflicts } from "@/features/division/utils/court-conflicts"
import { visibleWeekDates } from "@/features/division/utils/week-dates"
import { firstPlayableWeek, leagueDay, placeDraftWeek, selectedWeek, shiftDate, weekBounds, weekRange } from "@/features/division/utils/schedule-week"
import type { CourtAvailability } from "@/features/court-availability/api/courtAvailability"
import { onLeagueClock } from "@/features/court-availability/league-clock"

const DIA_NOMBRES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
const DIA_NOMBRES_FULL = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]
const UNASSIGNED_COURT = "__UNASSIGNED__"

function formatFechaFull(fecha: string): string {
  const [y, m, d] = fecha.split("-")
  const date = new Date(Number(y), Number(m) - 1, Number(d))
  if (isNaN(date.getTime())) return fecha
  return `${DIA_NOMBRES_FULL[date.getDay()]} ${d}/${m}/${y}`
}

function getDayOfWeek(fecha: string): number {
  const [y, m, d] = fecha.split("-")
  const date = new Date(Number(y), Number(m) - 1, Number(d))
  if (isNaN(date.getTime())) return 1
  return date.getDay()
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number)
  return h * 60 + (m || 0)
}

function getSlotInterval(slot: TimeSlotConfig): { start: number; end: number } | null {
  if (!slot.fecha || !slot.horaInicio || !slot.horaFin) return null
  const start = localDateFromString(slot.fecha)
  const end = localDateFromString(slot.fecha)
  const [startHour, startMinute] = slot.horaInicio.split(":").map(Number)
  const [endHour, endMinute] = slot.horaFin.split(":").map(Number)
  if ([startHour, startMinute, endHour, endMinute].some(Number.isNaN)) return null
  start.setHours(startHour, startMinute, 0, 0)
  end.setHours(endHour, endMinute, 0, 0)
  if (end <= start) end.setDate(end.getDate() + 1)
  return { start: start.getTime(), end: end.getTime() }
}

interface Props {
  timeZone?: string
  divisionId: string
  /**
   * Con `false` la división es de puro cuadro: no hay slots regulares derivados de los equipos,
   * ni complemento, ni equipo que descansa. Los partidos salen del bracket.
   */
  faseLiga?: boolean
  embedded?: boolean
  isFocused?: boolean
  isGeneratingJornada: boolean
  onGenerateJornada: () => void
  scrollRef?: { current: any }
  scrollOffsetRef?: { current: number }
}

export default function DivisionScheduleManager({ divisionId, timeZone, faseLiga = true, embedded, isFocused = true, isGeneratingJornada, onGenerateJornada, scrollRef, scrollOffsetRef }: Props) {
  const Palette = usePalette()
  const toast = useToast()
  const qc = useQueryClient()
  const internalScrollRef = useRef<any>(null)
  const internalScrollOffsetRef = useRef(0)
  const activeScrollRef = scrollRef ?? internalScrollRef
  const activeScrollOffsetRef = scrollOffsetRef ?? internalScrollOffsetRef

  const { data: division, isLoading, error: divError, refetch: refetchDiv } = useQuery({
    queryKey: ["division", divisionId],
    queryFn: () => divisionApi.getById(divisionId!),
    enabled: isFocused && !!divisionId,
  })

  const { data: links = [] } = useDivisionEquipos(divisionId!, isFocused)
  const divisionTeams = useMemo(() => links.map((link) => link.equipo), [links])
  const schedule = useDivisionScheduleStore((s) => (divisionId ? s.schedules[divisionId] : undefined))
  const initSchedule = useDivisionScheduleStore((s) => s.initSchedule)
  const setSlotTeams = useDivisionScheduleStore((s) => s.setSlotTeams)
  const setSlotCancha = useDivisionScheduleStore((s) => s.setSlotCancha)
  const clearSlot = useDivisionScheduleStore((s) => s.clearSlot)
  const addSlot = useDivisionScheduleStore((s) => s.addSlot)
  const removeSlot = useDivisionScheduleStore((s) => s.removeSlot)
  const replaceSlots = useDivisionScheduleStore((s) => s.replaceSlots)
  const moveSlotToTime = useDivisionScheduleStore((s) => s.moveSlotToTime)
  const setDescansoEquipoId = useDivisionScheduleStore((s) => s.setDescansoEquipoId)
  const setPlayoffMode = useDivisionScheduleStore((s) => s.setPlayoffMode)
  const clearEliminatoriaSlots = useDivisionScheduleStore((s) => s.clearEliminatoriaSlots)
  const habilitados = useDivisionScheduleStore((s) => (divisionId ? s.habilitados[divisionId] : undefined))
  const advanceSchedule = useDivisionScheduleStore((s) => s.advanceSchedule)
  const selectWeek = useDivisionScheduleStore((s) => s.selectWeek)
  const applyWeek = useDivisionScheduleStore((s) => s.applyWeek)

  const ligaId = division?.ligaId

  const [pickingSlot, setPickingSlot] = useState<{ slotId: string; side: "local" | "visitante" } | null>(null)
  const [timePickerSlot, setTimePickerSlot] = useState<TimeSlotConfig | null>(null)
  const [dayPickerSlot, setDayPickerSlot] = useState<TimeSlotConfig | null>(null)
  const [pendingCourtMove, setPendingCourtMove] = useState<
    { slot: TimeSlotConfig; fecha: string; placement: DayPlacement; courtName: string } | null
  >(null)
  const [showDescansoPicker, setShowDescansoPicker] = useState(false)
  const [canchaPickerSlotId, setCanchaPickerSlotId] = useState<string | null>(null)
  const [selectedCourtId, setSelectedCourtId] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [expandedDay, setExpandedDay] = useState<string | null>(null)
  const [pendingDeleteSlotId, setPendingDeleteSlotId] = useState<string | null>(null)
  const [focusedSlotId, setFocusedSlotId] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const autoOpenedRef = useRef<string | null>(null)
  const slotCardRefs = useRef<Record<string, any>>({})
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const disarmDelete = useCallback(() => setPendingDeleteSlotId(null), [])

  const { data: rondas = [], isSuccess: rondasLoaded, error: roundsError, refetch: retryRounds } = useRondasPlayoff(divisionId!, isFocused)
  const playoffMode = rondas.length > 0

  useEffect(() => {
    if (!divisionId || !rondasLoaded) return
    if (playoffMode) {
      setPlayoffMode(divisionId, true)
    } else {
      clearEliminatoriaSlots(divisionId)
      setPlayoffMode(divisionId, false)
    }
  }, [divisionId, playoffMode, rondasLoaded, clearEliminatoriaSlots, setPlayoffMode])

  const slots = useMemo(() => schedule?.slots ?? [], [schedule])
  useEffect(() => {
    if (!divisionId || slots.length === 0) return
    const repaired = ensureUniqueSlotIds(slots)
    const changed = repaired.length !== slots.length || repaired.some((slot, index) => slot.id !== slots[index]?.id)
    if (changed) replaceSlots(divisionId, repaired)
  }, [divisionId, slots, replaceSlots])
  // Union across courts: the day tabs must show every day the division plays somewhere.
  // Deliberately independent of the court list — availabilityRange depends on weekDates, which
  // depends on this, so pulling canchas in here would create a cycle. Whether a given court
  // accepts a day is decided per placement anyway.
  const validDays = useMemo(() => unionOfPlayDays(division), [division])

  const { data: lastJornada, isSuccess: lastJornadaLoaded, error: historyError, refetch: retryHistory } = useQuery({
    queryKey: ["last-jornada", divisionId],
    queryFn: async () => {
      const result = await jornadaApi.listByDivisionPaginated(divisionId!, 1, 1)
      return result.rows?.[0] ?? null
    },
    enabled: isFocused && !!divisionId,
  })

  const weekly = faseLiga && !playoffMode && rondasLoaded
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (!isFocused) return
    const refreshDay = () => setNow(new Date())
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") refreshDay() })
    const timer = setInterval(refreshDay, 60_000)
    refreshDay()
    return () => { subscription.remove(); clearInterval(timer) }
  }, [isFocused])
  const today = timeZone ? leagueDay(now.toISOString(), timeZone) : formatDateObj(now)
  const initial = !lastJornada ? division?.fechaInicio?.split("T")[0] : undefined
  const lastStart = lastJornada?.fechaInicio ?? lastJornada?.partidos?.map((p) => p.fecha).filter((d): d is string => !!d).sort()[0]
  const { monday, minimum } = weekBounds(today, lastStart && leagueDay(lastStart, timeZone), initial)
  const context = lastJornada?.id ?? `first:${initial ?? ""}`
  const required = Math.floor((habilitados?.length ?? 0) / 2) + slots.filter((s) => s.tipo === "amistoso" || s.tipo === "complemento").length
  const freeCandidates = useCallback((week: string, data: CourtAvailability) => {
    if (!division?.duracionPartido) return []
    const configs = new Map<string, CourtScheduleConfig>()
    if (data.mode === "MULTIPLE") {
      for (const [id, config] of resolveCourtSchedules(division, data.canchas)) {
        if (id) configs.set(id, config)
      }
    }
    return buildSlotCandidates(configs, division.diasPartido ?? "", division.horarioPartido ?? "",
      division.duracionPartido, division.descanso ?? 0, localDateFromString(week), [], minimum)
      .filter((candidate) => !isCourtOccupiedForSlot({ ...candidate, id: "" }, candidate.canchaId, data, []))
  }, [division, minimum])
  // Only a partial week needs a capacity check before choosing the default week.
  const partial = weekly && minimum > monday
  const firstRange = weekRange(monday)
  const partialQuery = useCourtAvailability(ligaId, firstRange.inicio, firstRange.fin, isFocused && lastJornadaLoaded && partial)
  const remaining = useMemo(() => partial && partialQuery.data ? freeCandidates(monday, onLeagueClock(partialQuery.data, timeZone)).length : 0,
    [partial, partialQuery.data, freeCandidates, monday, timeZone])
  const firstWeek = firstPlayableWeek({ monday, minimum }, remaining, required)
  const week = selectedWeek(firstWeek, context, schedule?.weekChoice)
  const weekDates = useMemo(
    () => weekly
      ? visibleWeekDates(week, validDays, slots.filter((s) => s.fecha >= week && s.fecha <= shiftDate(week, 6))).filter((d) => d >= minimum)
      : visibleWeekDates(schedule?.refDate, validDays, slots),
    [weekly, week, minimum, schedule?.refDate, validDays, slots],
  )
  const availabilityRange = useMemo(() => {
    if (weekly) return weekRange(week)
    const dates = slots.map((slot) => slot.fecha).filter(Boolean).sort()
    let first = dates[0] ?? weekDates[0] ?? schedule?.refDate ?? scheduleReferenceDate(lastJornada?.fechaInicio, division?.fechaInicio, division?.diasPartido ?? '')
    if (!first) {
      const next = new Date()
      next.setHours(0, 0, 0, 0)
      const daysUntilMonday = next.getDay() === 0 ? 1 : 8 - next.getDay()
      next.setDate(next.getDate() + daysUntilMonday)
      first = formatDateObj(next)
    }
    let last = dates.at(-1) ?? weekDates.at(-1)
    if (!last) {
      const end = localDateFromString(first)
      end.setDate(end.getDate() + 7)
      last = formatDateObj(end)
    }
    return {
      inicio: new Date(`${first}T00:00:00`).toISOString(),
      fin: new Date(`${last}T23:59:59.999`).toISOString(),
    }
  }, [weekly, week, lastJornada?.fechaInicio, division?.fechaInicio, division?.diasPartido, schedule?.refDate, slots, weekDates])
  const selectedQuery = useCourtAvailability(ligaId, availabilityRange.inicio, availabilityRange.fin, isFocused && (!partial || !!partialQuery.data))
  const availabilityQuery = partial && !partialQuery.data ? partialQuery : selectedQuery
  const availability = useMemo(() => weekly && availabilityQuery.data
    ? onLeagueClock(availabilityQuery.data, timeZone) : availabilityQuery.data, [weekly, availabilityQuery.data, timeZone])
  const canchas = useMemo(() => availability?.canchas ?? [], [availability?.canchas])
  const courtIds = useMemo(() => canchas.map((court) => court.id), [canchas])

  const horarioFor = useCallback(
    (canchaId?: string) => scheduleForCourt(division, canchas, canchaId).horarioPartido,
    [division, canchas],
  )

  // Feeds the per-court day check: a court must not receive a slot on a day it does not play.
  const diasFor = useCallback(
    (canchaId?: string) => scheduleForCourt(division, canchas, canchaId).diasPartido,
    [division, canchas],
  )


  // Each court can have its own days and ranges; these three derive everything else.
  const courtSchedules = useMemo(() => {
    const resolved = resolveCourtSchedules(division, canchas)
    const map = new Map<string, CourtScheduleConfig>()
    for (const [canchaId, schedule] of resolved) {
      if (canchaId) map.set(canchaId, schedule)
    }
    return map
  }, [division, canchas])


  // Solo estas canchas pueden recibir un slot. El fallback a todas las canchas cubre las ligas
  // sin configuración por cancha, donde `courtSchedules` ya resuelve a la liga entera.
  const playableCourtIds = useMemo(
    () => (courtSchedules.size > 0 ? [...courtSchedules.keys()] : courtIds),
    [courtSchedules, courtIds],
  )

  // El orden manda al recortar: los slots en canchas no jugables no están en la lista, así que
  // caen al final del ranking y son los primeros en salir.
  const activeSlots = useMemo(() => getActiveSlots(slots, equiposDisponiblesParaRegulares(habilitados ?? [], slots), playoffMode, playableCourtIds), [slots, habilitados, playoffMode, playableCourtIds])
  // Antes esto era `habilitados impares && !hasComplementoSlot`, copiado en tres sitios. Ya no
  // basta: un complemento cuyo equipo de puntos repite no absorbe al sobrante. Se mide cuántos
  // equipos quedan de verdad para los regulares.
  const descansoObligatorio = useMemo(
    () => faseLiga && !playoffMode && exigeEquipoQueDescansa(habilitados, activeSlots),
    [faseLiga, playoffMode, habilitados, activeSlots],
  )
  // En un cuadro no se habilitan equipos —los define el bracket—, así que lo que habilita
  // generar es tener partidos programados.
  const puedeGenerarJornada = faseLiga ? (habilitados ?? []).length >= 2 : activeSlots.length > 0
  // Descuenta lo que el complemento se lleva: prometer un slot regular que nunca se puede
  // llenar deja un hueco que al generar la jornada simplemente no produce partido.
  const maxRegularSlots = useMemo(
    () => (faseLiga ? Math.floor(equiposDisponiblesParaRegulares(habilitados ?? [], activeSlots) / 2) : 0),
    [faseLiga, habilitados, activeSlots],
  )
  const visibleSlots = useMemo(() => {
    if (habilitados === undefined) return activeSlots
    const habSet = new Set(habilitados)
    return activeSlots.map((s) => ({
      ...s,
      equipoLocalId: s.equipoLocalId && habSet.has(s.equipoLocalId) ? s.equipoLocalId : undefined,
      equipoVisitanteId: s.equipoVisitanteId && habSet.has(s.equipoVisitanteId) ? s.equipoVisitanteId : undefined,
    }))
  }, [activeSlots, habilitados])

  const partidosEliminatoria = useMemo(() => rondas.flatMap((ronda) =>
    ronda.partidos.map((partido) => ({
      id: partido.id,
      rondaNombre: ronda.nombre,
      rondaOrden: ronda.orden,
      llave: partido.llave ?? 0,
      equipoLocalId: partido.equipoLocalId,
      equipoVisitanteId: partido.equipoVisitanteId,
      estado: partido.estado,
      jornadaId: partido.jornadaId,
    })),
  ), [rondas])

  useEffect(() => {
    if (!divisionId || !playoffMode || partidosEliminatoria.length === 0) return

    const uniquePartidos = partidosEliminatoria.filter(
      (p, i, arr) => arr.findIndex((x) => x.id === p.id) === i
    ).sort((left, right) => left.rondaOrden - right.rondaOrden || left.llave - right.llave)

    const pending = uniquePartidos.filter(isSchedulablePlayoffMatch)
    const schedulableIds = new Set(pending.map((partido) => partido.id))
    let slotsToKeep = slots.filter((s) => {
      if (s.tipo !== 'eliminatoria') return true
      return !!s.partidoId && schedulableIds.has(s.partidoId)
    })

    // Remove eliminatoria slots without partidoId (stale) and deduplicate by partidoId
    const seenPartidoId = new Set<string>()
    slotsToKeep = slotsToKeep.filter((s) => {
      if (s.tipo !== 'eliminatoria') return true
      if (!s.partidoId) return false
      if (seenPartidoId.has(s.partidoId)) return false
      seenPartidoId.add(s.partidoId)
      return true
    })

    const existingIds = new Set(slotsToKeep.filter((s) => s.tipo === 'eliminatoria' && s.partidoId).map((s) => s.partidoId))
    const nuevos = pending.filter((p) => !existingIds.has(p.id))

    // Update existing eliminatoria slots with latest server team data
    const pendingMap = new Map(pending.map((p) => [p.id, p]))
    slotsToKeep = slotsToKeep.map((s) => {
      if (s.tipo !== 'eliminatoria' || !s.partidoId) return s
      const match = pendingMap.get(s.partidoId)
      if (!match) return s
      return { ...s, equipoLocalId: match.equipoLocalId ?? undefined, equipoVisitanteId: match.equipoVisitanteId ?? undefined }
    })

    // Detect if team data changed (not just new slots added)
    let teamDataChanged = false
    if (nuevos.length === 0 && slotsToKeep.length === slots.length) {
      for (const s of slots) {
        if (s.tipo !== 'eliminatoria') continue
        const match = pendingMap.get(s.partidoId ?? '')
        if (!match) continue
        if (s.equipoLocalId !== (match.equipoLocalId ?? undefined) ||
            s.equipoVisitanteId !== (match.equipoVisitanteId ?? undefined)) {
          teamDataChanged = true
          break
        }
      }
    }
    // Detect if any eliminatoria slot has a non-canonical ID or is stale (no partidoId)
    const needsNormalization = slots.some(
      (s) => s.tipo === 'eliminatoria' && (s.id !== `elim-${s.partidoId}` || !s.partidoId)
    )

    // Keep the automatic playoff slots at the exact weekly capacity.
    const totalEliminatorias = slotsToKeep.filter((s) => s.tipo === 'eliminatoria').length + nuevos.length
    const baseRegular = maxRegularSlots
    const targetSlotCount = Math.max(0, baseRegular - totalEliminatorias)
    const autoAmistosoCount = slotsToKeep.filter((s) => s.tipo === 'amistoso' && !isSlotManual(s)).length
    const needsSlotCountNormalization = autoAmistosoCount !== targetSlotCount
    if (!teamDataChanged && nuevos.length === 0 && slotsToKeep.length === slots.length && !needsNormalization && !needsSlotCountNormalization) return

    const validDays = parseDiasPartido(division?.diasPartido ?? "sab")
    const initialDate = !lastJornada ? division?.fechaInicio?.split('T')[0] : undefined
    const refDate = schedule?.refDate ?? slots[0]?.fecha ?? scheduleReferenceDate(lastJornada?.fechaInicio, initialDate, division?.diasPartido ?? '', courtSchedules) ?? (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}` })()

    // Grilla por cancha: cada candidato trae la cancha que lo ofrece, con sus días y su rango.
    const defaultCandidates = bracketCandidates(
      courtSchedules,
      division?.diasPartido ?? "sab",
      division?.horarioPartido ?? "08:00-20:00",
      division?.duracionPartido ?? 60,
      division?.descanso ?? 0,
      refDate,
      playableCourtIds,
    )

    const inheritedCandidates = [...new Set(nuevos.map((partido) => partido.rondaOrden))].flatMap((roundOrder) => {
      const matchCount = nuevos.filter((partido) => partido.rondaOrden === roundOrder).length
      return inheritedPlayoffCandidates(rondas, roundOrder, refDate)
        .filter((candidate) => validDays.includes(localDateFromString(candidate.fecha).getDay())
          && isTimeSlotWithinRanges(division?.horarioPartido ?? "08:00-20:00", candidate.horaInicio, candidate.horaFin))
        .slice(0, matchCount)
    })
    const seenCandidates = new Set<string>()
    const candidates = [...inheritedCandidates, ...defaultCandidates].filter((candidate) => {
      if (initialDate && candidate.fecha < initialDate) return false
      const key = slotOccupancyKey(candidate)
      if (seenCandidates.has(key)) return false
      seenCandidates.add(key)
      return true
    })

    // Remove eliminatoria participants from regular/special slots
    const finalSlots = reconcilePlayoffSlots(slotsToKeep, nuevos, targetSlotCount, candidates)
    const elimTeamIds = new Set<string>()
    for (const p of nuevos) {
      if (p.equipoLocalId) elimTeamIds.add(p.equipoLocalId)
      if (p.equipoVisitanteId) elimTeamIds.add(p.equipoVisitanteId)
    }
    for (const s of slotsToKeep) {
      if (s.tipo !== 'eliminatoria') continue
      if (s.equipoLocalId) elimTeamIds.add(s.equipoLocalId)
      if (s.equipoVisitanteId) elimTeamIds.add(s.equipoVisitanteId)
    }
    const cleanedSlots = finalSlots.map((s) => {
      if (s.tipo === 'eliminatoria') return s
      let { equipoLocalId, equipoVisitanteId } = s
      if (equipoLocalId && elimTeamIds.has(equipoLocalId)) equipoLocalId = undefined
      if (equipoVisitanteId && elimTeamIds.has(equipoVisitanteId)) equipoVisitanteId = undefined
      return { ...s, equipoLocalId, equipoVisitanteId }
    })

    if (JSON.stringify(cleanedSlots) !== JSON.stringify(slots)) {
      replaceSlots(divisionId!, cleanedSlots)
      if (schedule?.descansoEquipoId && elimTeamIds.has(schedule.descansoEquipoId)) {
        setDescansoEquipoId(divisionId!, undefined)
      }
    }
  }, [partidosEliminatoria, courtSchedules, divisionId, division?.fechaInicio, lastJornada, division?.horarioPartido, division?.duracionPartido, division?.descanso, division?.diasPartido, habilitados, maxRegularSlots, playableCourtIds, rondas, slots, replaceSlots, schedule?.descansoEquipoId, schedule?.refDate, setDescansoEquipoId, playoffMode])

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["division", divisionId] }),
        qc.invalidateQueries({ queryKey: ["division-equipos", divisionId] }),
        qc.invalidateQueries({ queryKey: ["last-jornada", divisionId] }),
        qc.invalidateQueries({ queryKey: ["rondas-playoff", divisionId] }),
        qc.invalidateQueries({ queryKey: ["court-availability", ligaId] }),
      ])
    } finally {
      setRefreshing(false)
    }
  }, [qc, divisionId, ligaId])

  // Sync schedule if refDate is out of sync with last jornada
  useEffect(() => {
    if (!lastJornadaLoaded || !rondasLoaded || weekly) return
    const initialDate = !lastJornada ? division?.fechaInicio?.split('T')[0] : undefined
    const expectedMonday = weekMondayFor(
      scheduleReferenceDate(lastJornada?.fechaInicio, initialDate, division?.diasPartido ?? '', courtSchedules),
      division?.diasPartido ?? '',
      courtSchedules,
    )
    if (schedule?.refDate && (localDateFromString(schedule.refDate).getTime() !== expectedMonday.getTime() || schedule.initialDateSnapshot !== initialDate)) {
      advanceSchedule(divisionId!, lastJornada?.fechaInicio, { faseLiga, initialDate })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekly, rondasLoaded, lastJornadaLoaded, lastJornada, schedule?.refDate, schedule?.initialDateSnapshot, division?.fechaInicio, division?.diasPartido, courtSchedules, faseLiga])

  const equiposHabilitados = useMemo(() => {
    const habSet = new Set(habilitados ?? [])
    return divisionTeams.filter((t) => habSet.has(t.id))
  }, [divisionTeams, habilitados])

  /** Para un slot regular o de eliminatoria: los habilitados que no juegan ya en otro de esos. */
  const assignedTeams = useMemo(
    () => {
      const comprometidos = equiposComprometidos(activeSlots)
      return equiposHabilitados.filter((t) => !comprometidos.has(t.id))
    },
    [equiposHabilitados, activeSlots],
  )

  const pickerTeams = useMemo(() => {
    if (!pickingSlot) return assignedTeams
    const currentSlot = slots.find((s) => s.id === pickingSlot.slotId)
    if (!currentSlot) return assignedTeams
    // Los dos lados del complemento y el amistoso ofrecen a todos: son partidos extra, y un equipo
    // que ya juega puede sumar otro. Antes solo se ampliaba para "Sin puntos", así que el selector
    // de "Puntos" recibía la lista recortada y le faltaban equipos.
    return permiteRepetirEquipo(currentSlot.tipo) ? equiposHabilitados : assignedTeams
  }, [pickingSlot, slots, assignedTeams, equiposHabilitados])

  const multipleCourts = availability?.mode === "MULTIPLE"
  // Las canchas donde esta división juega, más cualquiera que ya tenga slots: filtrar por
  // configuración sola volvería invisible un partido heredado en una cancha que se dejó fuera.
  const visibleCourts = useMemo(() => {
    const withSlots = new Set(visibleSlots.map((slot) => slot.canchaId).filter((id): id is string => !!id))
    return canchas.filter((court) => courtSchedules.has(court.id) || withSlots.has(court.id))
  }, [canchas, courtSchedules, visibleSlots])

  // Con una sola cancha usable no hay nada que elegir: ni pestañas, ni botón de cancha, ni fallback.
  const showCanchaPicker = multipleCourts && visibleCourts.length > 1
  const courtSetupError = multipleCourts && canchas.length < 2
  const unassignedCourtSlots = visibleSlots.filter((slot) => !slot.canchaId).length
  const selectedCourtIsAvailable = visibleCourts.some((court) => court.id === selectedCourtId)
    || (selectedCourtId === UNASSIGNED_COURT && unassignedCourtSlots > 0)
  const activeCourtFilter = showCanchaPicker
    ? (selectedCourtIsAvailable ? selectedCourtId : visibleCourts[0]?.id ?? null)
    : null
  const displayedSlots = useMemo(() => {
    if (!activeCourtFilter) return visibleSlots
    if (activeCourtFilter === UNASSIGNED_COURT) return visibleSlots.filter((slot) => !slot.canchaId)
    return visibleSlots.filter((slot) => slot.canchaId === activeCourtFilter)
  }, [activeCourtFilter, visibleSlots])
  const daySlotCount = useMemo(() => {
    const count: Record<string, number> = {}
    for (const slot of displayedSlots) count[slot.fecha] = (count[slot.fecha] ?? 0) + 1
    return count
  }, [displayedSlots])

  useEffect(() => () => {
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current)
  }, [])

  useEffect(() => {
    if (!focusedSlotId || !displayedSlots.some((slot) => slot.id === focusedSlotId)) return
    const timeout = setTimeout(() => {
      const target = slotCardRefs.current[focusedSlotId]
      const scroller = activeScrollRef.current
      if (!target?.measureInWindow || !scroller?.measureInWindow || !scroller?.scrollTo) return
      target.measureInWindow((_x: number, targetY: number) => {
        scroller.measureInWindow((_scrollX: number, scrollY: number) => {
          scroller.scrollTo({ y: Math.max(0, activeScrollOffsetRef.current + targetY - scrollY - 120), animated: true })
        })
      })
    }, 120)
    return () => clearTimeout(timeout)
  }, [activeCourtFilter, activeScrollOffsetRef, activeScrollRef, displayedSlots, expandedDay, focusedSlotId])

  // Mirrors the store's own guard; must include the per-court config or editing one court's
  // hours would leave the generated slots stale.
  const courtSchedulesSnapshot = useMemo(() => (courtSchedules.size > 0
    ? JSON.stringify([...courtSchedules.entries()].sort((a, b) => a[0].localeCompare(b[0])))
    : undefined), [courtSchedules])

  const scheduleConfigurationChanged = !!schedule && !!division && (
    schedule.slotDistributionVersion !== SLOT_DISTRIBUTION_VERSION
    || schedule.horarioSnapshot !== (division.horarioPartido ?? undefined)
    || schedule.diasSnapshot !== (division.diasPartido ?? undefined)
    || schedule.duracionSnapshot !== division.duracionPartido
    || schedule.descansoSnapshot !== (division.descanso ?? 0)
    || schedule.courtSchedulesSnapshot !== courtSchedulesSnapshot
  )
  const weeklyCandidates = useMemo(() => weekly && availability ? freeCandidates(week, availability) : [],
    [weekly, availability, freeCandidates, week])
  const needsWeekUpdate = weekly && (scheduleConfigurationChanged || schedule?.refDate !== week
    || schedule?.minimumDate !== minimum || activeSlots.length < required
    || activeSlots.some((s) => s.fecha < minimum || s.fecha < week || s.fecha > shiftDate(week, 6)))
  const weekFull = needsWeekUpdate && !!availability && weeklyCandidates.length < required
  useEffect(() => {
    if (!needsWeekUpdate || !isFocused || !lastJornadaLoaded || !division?.duracionPartido || !availability
      || !habilitados || habilitados.length < 2 || isGeneratingJornada || weekFull || courtSetupError
      || schedule?.playoffMode || slots.some((s) => s.tipo === "eliminatoria")) return
    const moved = placeDraftWeek(activeSlots, week, weeklyCandidates, maxRegularSlots)
    if (!moved) return
    // Trim inactive regular slots on a week change so an older date cannot outrank a moved fixture.
    const hidden = slots.filter((s) => !activeSlots.includes(s) && s.fecha >= minimum && s.fecha >= week && s.fecha <= shiftDate(week, 6))
    applyWeek({
      ...schedule, divisionId, refDate: week, minimumDate: minimum, initialDateSnapshot: initial,
      weekChoice: week > firstWeek ? { monday: week, context } : undefined,
      slots: ensureUniqueSlotIds([...moved, ...hidden]), playoffMode: false,
      horarioSnapshot: division.horarioPartido ?? undefined, diasSnapshot: division.diasPartido ?? undefined,
      duracionSnapshot: division.duracionPartido, descansoSnapshot: division.descanso ?? 0,
      courtSchedulesSnapshot, slotDistributionVersion: SLOT_DISTRIBUTION_VERSION,
    })
  }, [needsWeekUpdate, isFocused, lastJornadaLoaded, division, availability, habilitados, isGeneratingJornada,
    weekFull, courtSetupError, slots, activeSlots, week, weeklyCandidates, maxRegularSlots, applyWeek, schedule,
    divisionId, minimum, initial, firstWeek, context, courtSchedulesSnapshot])
  const courtPlan = useMemo(
    () => availability ? planFromAvailability(activeSlots, availability, playableCourtIds) : null,
    [activeSlots, availability, playableCourtIds],
  )
  const conflictSlotIds = useMemo(
    () => new Set(courtPlan?.conflicts.map((conflict) => conflict.slotId) ?? []),
    [courtPlan],
  )
  const conflictSummary = useMemo(
    () => summarizeCourtConflicts(courtPlan?.conflicts ?? [], new Map(canchas.map((court) => [court.id, court.nombre]))),
    [canchas, courtPlan],
  )

  useEffect(() => {
    if (!multipleCourts || !courtPlan || needsWeekUpdate) return
    const nextSlots = applyAutomaticCourtAssignments(slots, courtPlan.slots, playableCourtIds)
    if (!nextSlots.some((slot, index) => slot.canchaId !== slots[index]?.canchaId)) return
    replaceSlots(divisionId, nextSlots)
  }, [courtPlan, divisionId, multipleCourts, playableCourtIds, replaceSlots, slots, needsWeekUpdate])

  const handleGenerateSlots = useCallback(() => {
    if (!division?.horarioPartido || !division?.duracionPartido || !division?.diasPartido) {
      toast.error("La división no tiene horario o días de partido configurados")
      return
    }
    if (availabilityQuery.isLoading) {
      toast.info("Verificando disponibilidad de canchas")
      return
    }
    if (availabilityQuery.error || !availability) {
      toast.error("No se pudo cargar la disponibilidad de canchas")
      return
    }
    if (courtSetupError) {
      toast.error("Configura al menos 2 canchas activas para usar el modo de múltiples canchas")
      return
    }
    const eliminatoriaCount = slots.filter((slot) => slot.tipo === "eliminatoria").length
    const regularSlotsNeeded = Math.max(0, maxRegularSlots - eliminatoriaCount)
    const initialDate = !lastJornada ? division.fechaInicio?.split('T')[0] : undefined
    const refDate = scheduleReferenceDate(lastJornada?.fechaInicio, initialDate, division.diasPartido, courtSchedules)
    // Capacity is the sum over courts of (horarios de esa cancha × sus días), so a division
    // with per-court schedules can hold more matches than días × horarios.
    const weeklyCapacity = initialDate
      ? buildSlotCandidates(courtSchedules, division.diasPartido, division.horarioPartido, division.duracionPartido, division.descanso ?? 0, weekMondayFor(refDate, division.diasPartido, courtSchedules), multipleCourts ? canchas.map((court) => court.id) : [], initialDate).length
      : courtSchedules.size > 0
      ? [...courtSchedules.values()].reduce((total, courtSchedule) => total
          + generateTimeSlots(courtSchedule.horarioPartido, division.duracionPartido!, division.descanso ?? 0).length
            * parseDiasPartido(courtSchedule.diasPartido).length, 0)
      : generateTimeSlots(division.horarioPartido, division.duracionPartido, division.descanso ?? 0).length
        * parseDiasPartido(division.diasPartido).length
    if (regularSlotsNeeded > weeklyCapacity) {
      toast.info(`Se necesitan ${regularSlotsNeeded} slots, pero la semana solo tiene capacidad para ${weeklyCapacity}. Agrega más horarios o días de juego.`)
      return
    }
    setGenerating(true)
    requestAnimationFrame(() => {
      initSchedule(divisionId, division.diasPartido!, division.horarioPartido!, division.duracionPartido!, division.descanso ?? 0, refDate, regularSlotsNeeded, habilitados, multipleCourts ? canchas.map((court) => court.id) : [], { courtSchedules, initialDate })
      setTimeout(() => setGenerating(false), 250)
    })
  }, [availability, availabilityQuery.error, availabilityQuery.isLoading, canchas, courtSchedules, courtSetupError, division, divisionId, habilitados, initSchedule, lastJornada, maxRegularSlots, multipleCourts, slots, toast])

  useEffect(() => {
    if (!faseLiga || !rondasLoaded || weekly) return
    if (!division?.horarioPartido || !division.duracionPartido || !division.diasPartido || !habilitados || habilitados.length < 2 || lastJornada === undefined || availabilityQuery.isLoading) return
    const hasManualEdits = slots.some((slot) => ((slot.equipoLocalId || slot.equipoVisitanteId) && slot.tipo !== "eliminatoria") || slot.tipo === "amistoso" || slot.tipo === "complemento") || !!schedule?.descansoEquipoId
    if (hasManualEdits && !scheduleConfigurationChanged) return
    if (!scheduleConfigurationChanged && slots.length > 0 && activeSlots.length >= maxRegularSlots) return
    const frame = requestAnimationFrame(handleGenerateSlots)
    return () => cancelAnimationFrame(frame)
  }, [weekly, rondasLoaded, activeSlots.length, availabilityQuery.isLoading, division?.diasPartido, division?.duracionPartido, division?.horarioPartido, faseLiga, habilitados, handleGenerateSlots, lastJornada, maxRegularSlots, schedule?.descansoEquipoId, scheduleConfigurationChanged, slots])

  useEffect(() => {
    const key = weekly ? `${divisionId}:${week}:${minimum}` : divisionId
    if (autoOpenedRef.current !== key && weekDates.length > 0 && !needsWeekUpdate) {
      const firstWithSlots = weekDates.find((fecha) => visibleSlots.some((slot) => slot.fecha === fecha))
      setExpandedDay(firstWithSlots ?? weekDates[0])
      autoOpenedRef.current = key
    }
  }, [weekDates, visibleSlots, weekly, divisionId, week, minimum, needsWeekUpdate])

  function formatDateObj(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
  }

  // Fallback courts, in the same order as the filter tabs the user sees.
  // Empty for single-court and fixed-court divisions, so no other court is ever offered.
  // Only the courts this division actually plays on. Offering the rest would place slots the
  // backend rejects at generation ("no está configurada para jugar en …").
  const courtOrder = useMemo<(string | undefined)[]>(
    () => (showCanchaPicker ? [...courtSchedules.keys()] : []),
    [courtSchedules, showCanchaPicker],
  )

  // Courts the league already booked for another division are not valid landing spots.
  const addSlotCourtBlocked = useCallback(
    (courtId: string | undefined, fecha: string, horaInicio: string, horaFin: string) => {
      // En cancha única no hay courtId que pasar, y aun así hay que respetar lo que ya reservaron
      // otras divisiones: el helper lo resuelve mirando el modo de la liga.
      if (!availability) return false
      if (!courtId && availability.mode !== "SINGLE") return false
      return isCourtOccupiedForSlot({ id: "", fecha, horaInicio, horaFin, canchaId: courtId }, courtId, availability, [])
    },
    [availability],
  )

  const courtPickerBlockedFor = useCallback(
    (courtId: string, fecha: string) => (time: GeneratedTimeSlot) =>
      addSlotCourtBlocked(courtId, fecha, time.horaInicio, time.horaFin),
    [addSlotCourtBlocked],
  )

  // Days the court picker may fall back to when the target court is full on the slot's own day.
  // Past days are excluded, same rule the day picker applies.
  const courtMoveDates = useMemo(() => {
    if (weekly) return weekDates
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(0, 0, 0, 0)
    return weekDates.filter((fecha) => localDateFromString(fecha) >= tomorrow)
  }, [weekly, weekDates])

  // Regulares visibles: `getActiveSlots` recorta los fantasmas, así que el conteo contra
  // `maxRegularSlots` debe medir lo que la pantalla muestra.
  const regularCount = useMemo(
    () => activeSlots.filter((slot) => (slot.tipo ?? 'regular') === 'regular').length,
    [activeSlots],
  )
  const puedeAgregarRegular = faseLiga && !playoffMode && regularCount < maxRegularSlots

  // Amistosos y complementos siempre; un regular solo cuando falta cupo para los equipos habilitados.
  const handleAddSlot = useCallback((tipo: 'regular' | 'amistoso' | 'complemento') => {
    if (tipo === 'regular' && !puedeAgregarRegular) {
      toast.info("Ya tienes todos los partidos regulares de esta jornada")
      return
    }
    // Prefer the court the user is currently looking at.
    // The viewed court is only a valid preference if the division plays there; otherwise fall
    // back to the first configured one so the slot never lands on an unconfigured court.
    const viewedCourt = showCanchaPicker && activeCourtFilter && activeCourtFilter !== UNASSIGNED_COURT
      ? activeCourtFilter
      : undefined
    const preferredCourtId = viewedCourt && courtSchedules.has(viewedCourt) ? viewedCourt : [...courtSchedules.keys()][0]
    const { slot: newSlot, reason } = addSlot(divisionId!, tipo, preferredCourtId, {
      courtOrder,
      isCourtBlocked: addSlotCourtBlocked,
      // La store guarda regulares recortados que la pantalla no muestra; sin esto bloquearían
      // celdas invisibles. Y cada cancha solo acepta su propia grilla de días y horas.
      occupancy: activeSlots,
      courtSchedules,
    })
    if (newSlot) {
      if (newSlot.canchaId) setSelectedCourtId(newSlot.canchaId)
      setExpandedDay(newSlot.fecha)
      setFocusedSlotId(newSlot.id)
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current)
      focusTimerRef.current = setTimeout(() => setFocusedSlotId(null), 3000)
    } else {
      toast.info(addSlotFailureMessage(reason))
    }
  }, [activeCourtFilter, activeSlots, addSlot, addSlotCourtBlocked, courtOrder, courtSchedules, divisionId, puedeAgregarRegular, showCanchaPicker, toast])

  // Real court bookings from the backend block a move just like draft slots do.
  // Only applies when a court is in play; single-court leagues keep the draft-only check.
  const dayMoveBlockedFor = useCallback((targetDate: string, courtId?: string) => {
    if (!dayPickerSlot || !courtId || !availability) return undefined
    return (time: GeneratedTimeSlot) => isCourtOccupiedForSlot(
      { ...dayPickerSlot, fecha: targetDate, horaInicio: time.horaInicio, horaFin: time.horaFin, canchaId: courtId },
      courtId,
      availability,
      [],
    )
  }, [availability, dayPickerSlot])

  // Free times on the slot's own court only — drives the "N horarios disponibles" label.
  const dayOptionsFor = useCallback((targetDate: string) => {
    if (!dayPickerSlot) return []
    return availableTimesForDay(
      dayPickerSlot,
      targetDate,
      activeSlots,
      horarioFor,
      division?.duracionPartido ?? 60,
      division?.descanso ?? 0,
      dayMoveBlockedFor(targetDate, dayPickerSlot.canchaId),
      diasFor,
    )
  }, [activeSlots, dayMoveBlockedFor, dayPickerSlot, diasFor, division?.descanso, division?.duracionPartido, horarioFor])

  // Own court first, then the rest — null when no court has room that day.
  const dayPlacementFor = useCallback((targetDate: string) => {
    if (!dayPickerSlot) return null
    return placementForDay(
      dayPickerSlot,
      targetDate,
      activeSlots,
      horarioFor,
      division?.duracionPartido ?? 60,
      division?.descanso ?? 0,
      courtOrder,
      (courtId) => dayMoveBlockedFor(targetDate, courtId),
      diasFor,
    )
  }, [activeSlots, courtOrder, dayMoveBlockedFor, dayPickerSlot, diasFor, division?.descanso, division?.duracionPartido, horarioFor])

  const applyDayMove = useCallback((slot: TimeSlotConfig, targetDate: string, placement: DayPlacement) => {
    replaceSlots(divisionId!, slots.map((s) => s.id === slot.id
      ? { ...s, fecha: targetDate, horaInicio: placement.horaInicio, horaFin: placement.horaFin, canchaId: placement.canchaId }
      : s))
    // Without this the slot would disappear behind the active court filter.
    if (placement.canchaId) setSelectedCourtId(placement.canchaId)
    setExpandedDay(targetDate)
    setFocusedSlotId(slot.id)
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current)
    focusTimerRef.current = setTimeout(() => setFocusedSlotId(null), 3000)
    setDayPickerSlot(null)
  }, [divisionId, replaceSlots, slots])

  const handleSelectDay = (targetDate: string) => {
    if (!dayPickerSlot) return
    const placement = dayPlacementFor(targetDate)
    if (!placement) {
      toast.info("El día seleccionado no tiene horarios disponibles")
      return
    }
    if (placement.canchaId === dayPickerSlot.canchaId) {
      applyDayMove(dayPickerSlot, targetDate, placement)
      return
    }
    setPendingCourtMove({
      slot: dayPickerSlot,
      fecha: targetDate,
      placement,
      courtName: canchas.find((court) => court.id === placement.canchaId)?.nombre ?? "otra cancha",
    })
    setDayPickerSlot(null)
  }

  const handleSelectTime = (horaInicio: string, horaFin: string) => {
    if (!timePickerSlot) return
    moveSlotToTime(divisionId!, timePickerSlot.id, horaInicio, horaFin)
    setTimePickerSlot(null)
  }

  const handleSelectTeam = (slotId: string, side: "local" | "visitante", teamId: string) => {
    const slot = slots.find((s) => s.id === slotId)
    if (!slot) return
    if (side === "local") {
      setSlotTeams(divisionId!, slotId, teamId, slot.equipoVisitanteId)
    } else {
      setSlotTeams(divisionId!, slotId, slot.equipoLocalId, teamId)
    }
  }

  const handleClearSlot = useCallback((slotId: string) => {
    const slot = slots.find((s) => s.id === slotId)
    if (!slot || slot.tipo === 'eliminatoria') return
    // Un regular solo se limpia: su cupo lo fijan los equipos habilitados, y borrarlo abría un
    // hueco que el relleno automático volvía a tapar en cualquier cancha libre de la liga.
    if (!canDeleteSlot(slot)) {
      clearSlot(divisionId!, slotId)
      setPendingDeleteSlotId(null)
      return
    }
    if (pendingDeleteSlotId === slotId) {
      removeSlot(divisionId!, slotId)
      setPendingDeleteSlotId(null)
    } else {
      clearSlot(divisionId!, slotId)
      setPendingDeleteSlotId(slotId)
    }
  }, [pendingDeleteSlotId, divisionId, clearSlot, removeSlot, slots])

  if (isLoading) {
    return (
      <View style={{ padding: Pad.xl, alignItems: "center" }}>
        <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans }}>Cargando...</Text>
      </View>
    )
  }

  if (divError || !division) {
    return <ErrorState message={(divError as Error).message} onRetry={() => refetchDiv()} />
  }
  if (historyError || roundsError) {
    return <ErrorState message="No se pudo consultar la programación de la división." onRetry={() => historyError ? retryHistory() : retryRounds()} />
  }

  const changeWeek = (delta: number) => {
    const target = shiftDate(week, delta * 7)
    if (target < firstWeek || isGeneratingJornada) return
    selectWeek(divisionId, target === firstWeek ? undefined : { monday: target, context })
    disarmDelete()
  }
  const weekLabel = (date: string) => localDateFromString(date).toLocaleDateString("es-MX", {
    day: "numeric", month: "short", year: "numeric",
  })
  const waitingForWeek = weekly && (!lastJornadaLoaded || needsWeekUpdate || !availability)
  const content = (
    <View style={{ gap: Gap.md }}>
      {weekly && lastJornadaLoaded && (!partial || partialQuery.data) ? (
        <View style={{ flexDirection: "row", alignItems: "center", padding: Pad.sm, borderRadius: Radius.lg, backgroundColor: Palette.surfaceLight }}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Semana anterior"
            disabled={week <= firstWeek || isGeneratingJornada} onPress={() => changeWeek(-1)}
            style={{ padding: Pad.md, opacity: week <= firstWeek || isGeneratingJornada ? 0.3 : 1 }}>
            <MaterialIcons name="chevron-left" color={Palette.cyan} size={26} />
          </TouchableOpacity>
          <View accessibilityLiveRegion="polite" style={{ flex: 1, alignItems: "center", gap: Gap.micro }}>
            <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 15 }}>Jornada {(lastJornada?.numero ?? 0) + 1}</Text>
            <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 12, textAlign: "center" }}>
              {weekLabel(week)} – {weekLabel(shiftDate(week, 6))}
            </Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Semana siguiente"
            disabled={isGeneratingJornada} onPress={() => changeWeek(1)}
            style={{ padding: Pad.md, opacity: isGeneratingJornada ? 0.3 : 1 }}>
            <MaterialIcons name="chevron-right" color={Palette.cyan} size={26} />
          </TouchableOpacity>
        </View>
      ) : null}
      {availabilityQuery.isLoading ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm, padding: Pad.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.md }}>
          <ActivityIndicator size="small" color={Palette.cyan} />
          <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>Cargando disponibilidad de canchas...</Text>
        </View>
      ) : availabilityQuery.error ? (
        <TouchableOpacity onPress={() => availabilityQuery.refetch()} style={{ padding: Pad.md, backgroundColor: Palette.danger10, borderRadius: Radius.md }}>
          <Text style={{ color: Palette.danger, fontFamily: Fonts.semiBold, fontSize: 12 }}>No se pudo cargar la disponibilidad. Toca para reintentar.</Text>
        </TouchableOpacity>
      ) : availability ? (
        <View style={{ padding: Pad.md, gap: Gap.micro, backgroundColor: courtSetupError ? Palette.danger10 : Palette.cyan10, borderRadius: Radius.md }}>
          <Text style={{ color: courtSetupError ? Palette.danger : Palette.text, fontFamily: Fonts.semiBold, fontSize: 13 }}>
            {availability.mode === "SINGLE" ? "Cancha única" : `${canchas.length} canchas activas`}
          </Text>
          <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 11 }}>
            {courtSetupError
              ? "El modo múltiples canchas requiere al menos 2 canchas activas."
              : `${availability.ocupaciones.length} ocupaciones guardadas en el rango`}
          </Text>
        </View>
      ) : null}
      {weekly && (!division.duracionPartido || !division.diasPartido || !division.horarioPartido) ? (
        <Text style={{ color: Palette.textMuted, fontFamily: Fonts.medium, fontSize: 13 }}>
          Configura los días, horarios y duración de los partidos para preparar la jornada.
        </Text>
      ) : weekFull ? (
        <Text style={{ color: Palette.danger, fontFamily: Fonts.medium, fontSize: 13 }}>
          Hay {weeklyCandidates.length} horarios libres para {required} partidos. Elige otra semana o amplía los horarios de la división.
        </Text>
      ) : null}
      {conflictSummary && !waitingForWeek ? (
        <View style={{ padding: Pad.md, gap: Gap.micro, backgroundColor: Palette.danger10, borderRadius: Radius.md, borderLeftWidth: 4, borderLeftColor: Palette.danger }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
            <MaterialIcons name="error-outline" size={18} color={Palette.danger} />
            <Text style={{ color: Palette.danger, fontFamily: Fonts.semiBold, fontSize: 13, flex: 1 }}>{conflictSummary.title}</Text>
          </View>
          <Text style={{ color: Palette.text, fontFamily: Fonts.sans, fontSize: 12 }}>{conflictSummary.detail}</Text>
          <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>{conflictSummary.remedy}</Text>
        </View>
      ) : null}
      {!faseLiga && slots.length === 0 ? (
        <View style={{ backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, alignItems: "center", paddingVertical: Pad.xxl, paddingHorizontal: Pad.base, gap: Gap.md, borderWidth: 1, borderColor: Palette.border }}>
          <MaterialIcons name="emoji-events" size={48} color={Palette.textMuted} />
          <Text style={{ color: Palette.text, fontSize: 15, fontFamily: Fonts.semiBold, textAlign: "center" }}>Genera el cuadro para programar</Text>
          <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans, textAlign: "center" }}>Esta división es de pura eliminatoria: los partidos salen del cuadro. Créalo en la pestaña Eliminatoria y aquí les asignas día, hora y cancha.</Text>
        </View>
      ) : habilitados && habilitados.length < 2 ? (
        <View style={{ backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, alignItems: "center", paddingVertical: Pad.xxl, paddingHorizontal: Pad.base, gap: Gap.md, borderWidth: 1, borderColor: Palette.border }}>
          <MaterialIcons name="group" size={48} color={Palette.textMuted} />
          <Text style={{ color: Palette.text, fontSize: 15, fontFamily: Fonts.semiBold, textAlign: "center" }}>Habilita al menos 2 equipos para continuar con la configuracion</Text>
        </View>
      ) : waitingForWeek ? null : slots.length === 0 && !generating ? (
        <View style={{ backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, alignItems: "center", paddingVertical: Pad.xl, paddingHorizontal: Pad.base, gap: Gap.sm, borderWidth: 1, borderColor: Palette.border }}>
          <MaterialIcons name="schedule" size={48} color={Palette.textMuted} />
          <Text style={{ color: Palette.text, fontSize: 15, fontFamily: Fonts.semiBold, textAlign: "center" }}>{habilitados?.length ?? 0} equipos habilitados</Text>
          <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans, textAlign: "center" }}>Genera {Math.floor((habilitados?.length ?? 0) / 2)} slots para la próxima jornada</Text>
        </View>
      ) : (
        <View style={{ gap: Gap.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: Pad.sm }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontFamily: Fonts.semiBold, color: Palette.text }}>Slots ({slots.length})</Text>
              <Text style={{ fontSize: 11, fontFamily: Fonts.sans, color: Palette.textMuted, marginTop: 2 }}>
                {faseLiga
                  ? `${maxRegularSlots} regulares · uno por cada par de equipos habilitados`
                  : "Los partidos salen del cuadro de eliminatorias"}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setHelpOpen(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <MaterialIcons name="info-outline" size={18} color={Palette.cyan} />
            </TouchableOpacity>
          </View>

          {weekDates.length > 0 ? (
            <>
              {showCanchaPicker ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Pad.base }}>
                  <View style={{ flexDirection: "row", gap: Gap.sm, paddingHorizontal: Pad.base }}>
                    {visibleCourts.map((cancha) => {
                      const isActive = activeCourtFilter === cancha.id
                      const count = visibleSlots.filter((slot) => slot.canchaId === cancha.id).length
                      return (
                        <TouchableOpacity
                          key={cancha.id}
                          onPress={() => setSelectedCourtId(cancha.id)}
                          activeOpacity={0.7}
                          style={{
                            backgroundColor: isActive ? Palette.cyan10 : Palette.surfaceLight,
                            borderRadius: Radius.md,
                            borderWidth: 1,
                            borderColor: isActive ? Palette.cyan : Palette.border,
                            paddingHorizontal: Pad.md,
                            paddingVertical: Pad.sm,
                            minWidth: 96,
                          }}
                        >
                          <Text style={{ color: isActive ? Palette.cyan : Palette.text, fontSize: 12, fontFamily: Fonts.semiBold }} numberOfLines={1}>{cancha.nombre}</Text>
                          <Text style={{ color: Palette.textMuted, fontSize: 11, fontFamily: Fonts.sans, marginTop: 2 }}>{count} slots</Text>
                        </TouchableOpacity>
                      )
                    })}
                    {unassignedCourtSlots > 0 ? (
                      <TouchableOpacity
                        onPress={() => setSelectedCourtId(UNASSIGNED_COURT)}
                        activeOpacity={0.7}
                        style={{
                          backgroundColor: activeCourtFilter === UNASSIGNED_COURT ? Palette.warning10 : Palette.surfaceLight,
                          borderRadius: Radius.md,
                          borderWidth: 1,
                          borderColor: activeCourtFilter === UNASSIGNED_COURT ? Palette.warning : Palette.border,
                          paddingHorizontal: Pad.md,
                          paddingVertical: Pad.sm,
                          minWidth: 96,
                        }}
                      >
                        <Text style={{ color: activeCourtFilter === UNASSIGNED_COURT ? Palette.warning : Palette.text, fontSize: 12, fontFamily: Fonts.semiBold }}>Sin asignar</Text>
                        <Text style={{ color: Palette.textMuted, fontSize: 11, fontFamily: Fonts.sans, marginTop: 2 }}>{unassignedCourtSlots} slots</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </ScrollView>
              ) : null}

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Pad.base }}>
                <View style={{ flexDirection: "row", gap: Gap.sm, paddingHorizontal: Pad.base }}>
                  {weekDates.map((fecha) => {
                    const count = daySlotCount[fecha] ?? 0
                    const isActive = expandedDay === fecha
                    return (
                      <TouchableOpacity
                        key={fecha}
                        onPress={() => setExpandedDay(fecha)}
                        activeOpacity={0.7}
                        style={{
                          backgroundColor: Palette.surfaceLight,
                          borderRadius: Radius.md,
                          paddingHorizontal: Pad.md,
                          paddingVertical: Pad.sm,
                          alignItems: "center",
                          minWidth: 70,
                          borderWidth: 1,
                          borderColor: isActive ? Palette.cyan : Palette.border,
                        }}
                      >
                        <Text style={{ color: isActive ? Palette.cyan : Palette.text, fontSize: 12, fontFamily: Fonts.semiBold }}>
                          {DIA_NOMBRES[getDayOfWeek(fecha)]}
                        </Text>
                        <Text style={{ color: Palette.textMuted, fontSize: 11, fontFamily: Fonts.sans, marginTop: 2 }}>
                          {count}
                        </Text>
                      </TouchableOpacity>
                    )
                  })}
                </View>
              </ScrollView>

              {weekDates.map((fecha) => {
                const daySlots = displayedSlots.filter((s) => s.fecha === fecha).sort((a, b) => timeToMinutes(a.horaInicio) - timeToMinutes(b.horaInicio))
                const count = daySlotCount[fecha] ?? 0
                const isExpanded = expandedDay === fecha

                return (
                  <View key={fecha} style={{ borderRadius: Radius.lg, overflow: "hidden", borderWidth: 1, borderColor: Palette.border }}>
                    <TouchableOpacity
                      onPress={() => setExpandedDay(isExpanded ? null : fecha)}
                      activeOpacity={0.7}
                      style={{
                        backgroundColor: Palette.surfaceLight,
                        paddingLeft: isExpanded ? Pad.sm : Pad.base,
                        paddingRight: Pad.base,
                        paddingVertical: Pad.md,
                        flexDirection: "row",
                        alignItems: "center",
                        borderLeftWidth: isExpanded ? 3 : 0,
                        borderLeftColor: Palette.cyan,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontFamily: Fonts.semiBold, color: Palette.text }}>
                          {formatFechaFull(fecha)}
                        </Text>
                        <Text style={{ fontSize: 12, fontFamily: Fonts.sans, color: Palette.textMuted, marginTop: 2 }}>
                          {`${count} slot${count !== 1 ? "s" : ""}`}
                        </Text>
                      </View>
                      <MaterialIcons
                        name={isExpanded ? "keyboard-arrow-up" : "keyboard-arrow-down"}
                        size={22}
                        color={Palette.textMuted}
                      />
                    </TouchableOpacity>
                    {isExpanded ? (
                      <View style={{ padding: Pad.base, gap: Gap.md, backgroundColor: Palette.surfaceLight, borderTopWidth: 1, borderTopColor: Palette.border }}>
                        {generating ? (
                          <View style={{ padding: Pad.xl, alignItems: "center", gap: Gap.md }}>
                            <ActivityIndicator size="large" color={Palette.cyan} />
                            <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>Configurando...</Text>
                          </View>
                        ) : daySlots.length > 0 ? daySlots.map((sl, slotIndex) => (
                          <View
                            key={`${sl.tipo === "eliminatoria" ? `partido-${sl.partidoId}` : `slot-${sl.id}`}-${sl.fecha}-${sl.horaInicio}-${slotIndex}`}
                            ref={(node) => {
                              if (node) slotCardRefs.current[sl.id] = node
                              else delete slotCardRefs.current[sl.id]
                            }}
                            collapsable={false}
                          >
                            <TimeSlotCard
                              slot={sl}
                              localNombre={divisionTeams.find((t) => t.id === sl.equipoLocalId)?.nombre}
                              visitanteNombre={divisionTeams.find((t) => t.id === sl.equipoVisitanteId)?.nombre}
                              canchaNombre={canchas.find((c: any) => c.id === sl.canchaId)?.nombre}
                              showDayPicker={validDays.length > 1}
                              showCanchaPicker={showCanchaPicker}
                              hasCourtConflict={conflictSlotIds.has(sl.id)}
                              canDelete={canDeleteSlot(sl)}
                              focused={focusedSlotId === sl.id}
                              pendingDelete={pendingDeleteSlotId === sl.id}
                              onSelectDay={(s) => { disarmDelete(); setDayPickerSlot(s) }}
                              onClearSlot={handleClearSlot}
                              onAssignTeam={(id, side) => { disarmDelete(); setPickingSlot({ slotId: id, side }) }}
                              onChangeTime={(s) => { disarmDelete(); setTimePickerSlot(s) }}
                              onSelectCancha={(slotId) => { disarmDelete(); setCanchaPickerSlotId(slotId) }}
                            />
                          </View>
                        )) : (
                          <View style={{ backgroundColor: Palette.black, borderRadius: Radius.md, padding: Pad.md, alignItems: "center" }}>
                            <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>Sin partidos programados</Text>
                          </View>
                        )}
                      </View>
                    ) : null}
                  </View>
                )
              })}
            </>
          ) : null}

          {descansoObligatorio ? (
            <View style={{ backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.base, gap: Gap.sm, borderWidth: 1, borderColor: schedule?.descansoEquipoId ? Palette.cyan : Palette.danger }}>
              <Text style={{ color: Palette.textMuted, fontSize: 11, fontFamily: Fonts.sans }}>Con número impar de equipos, uno debe descansar esta jornada</Text>
              <TouchableOpacity onPress={() => setShowDescansoPicker(true)} activeOpacity={0.7} style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
                <MaterialIcons name="hotel" size={18} color={Palette.cyan} />
                {schedule?.descansoEquipoId ? (
                  <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold, flex: 1 }}>{divisionTeams.find((t) => t.id === schedule.descansoEquipoId)?.nombre}</Text>
                ) : (
                  <Text style={{ color: Palette.danger, fontSize: 14, fontFamily: Fonts.sans, flex: 1 }}>Obligatorio: elegir equipo que descansa</Text>
                )}
                <MaterialIcons name="keyboard-arrow-down" size={20} color={Palette.cyan} />
              </TouchableOpacity>
            </View>
          ) : null}

          {descansoObligatorio ? (
            <Text style={{ color: Palette.textMuted, fontSize: 11, fontFamily: Fonts.sans, marginTop: Gap.sm }}>O puedes agregar un partido Completar para que ese equipo no se quede sin jugar</Text>
          ) : null}
          {/* En un cuadro puro los partidos salen del bracket: ni complemento ni amistoso tienen
              sentido, y la fila entera sobra — dejarla vacía ocuparía espacio sin ofrecer nada. */}
          {faseLiga ? (
            <View style={{ flexDirection: "row", gap: Gap.sm }}>
              {!playoffMode ? (
                <>
                  <TouchableOpacity
                    onPress={() => handleAddSlot('regular')}
                    activeOpacity={0.7}
                    disabled={!puedeAgregarRegular}
                    style={{ flex: 1, backgroundColor: Palette.cyan, borderRadius: Radius.md, padding: Pad.md, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: Gap.sm, opacity: puedeAgregarRegular ? 1 : 0.4 }}
                  >
                    <MaterialIcons name="sports-soccer" size={18} color={Palette.onAccent} />
                    <Text style={{ color: Palette.onAccent, fontSize: 13, fontFamily: Fonts.semiBold }}>Regular</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleAddSlot('complemento')}
                    activeOpacity={0.7}
                    style={{ flex: 1, backgroundColor: Palette.warning, borderRadius: Radius.md, padding: Pad.md, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: Gap.sm }}
                  >
                    <MaterialIcons name="group-add" size={18} color={Palette.onAccent} />
                    <Text style={{ color: Palette.onAccent, fontSize: 13, fontFamily: Fonts.semiBold }}>Completar</Text>
                  </TouchableOpacity>
                </>
              ) : null}
              <TouchableOpacity
                onPress={() => handleAddSlot('amistoso')}
                activeOpacity={0.7}
                style={{ flex: 1, backgroundColor: Palette.success, borderRadius: Radius.md, padding: Pad.md, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: Gap.sm }}
              >
                <MaterialIcons name="sports-kabaddi" size={18} color={Palette.onAccent} />
                <Text style={{ color: Palette.onAccent, fontSize: 13, fontFamily: Fonts.semiBold }}>Amistoso</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      )}

      {puedeGenerarJornada && !waitingForWeek && rondasLoaded && lastJornadaLoaded ? (
        <View style={{ gap: Gap.sm, paddingTop: Gap.md, borderTopWidth: 1, borderTopColor: Palette.border }}>
          <TouchableOpacity
            activeOpacity={0.7}
             onPress={() => {
               if (availabilityQuery.isLoading) {
                 toast.info("Espera a que termine la verificación de canchas")
                 return
               }
               if (availabilityQuery.error || !availability) {
                 toast.error("No se pudo verificar la disponibilidad de canchas")
                 return
               }
                if (courtSetupError) {
                 toast.error("Configura al menos 2 canchas activas antes de generar")
                  return
                }
               if (conflictSummary) {
                 toast.error(conflictSummary.remedy)
                 return
               }
              for (let i = 0; i < activeSlots.length; i++) {
                const current = activeSlots[i]
                const currentCanchaKey = current.canchaId ?? "__sin_cancha__"
                const currentInterval = getSlotInterval(current)
                if (!currentInterval) continue
                for (let j = i + 1; j < activeSlots.length; j++) {
                  const other = activeSlots[j]
                  const otherCanchaKey = other.canchaId ?? "__sin_cancha__"
                  if (otherCanchaKey !== currentCanchaKey) continue
                  const otherInterval = getSlotInterval(other)
                  if (!otherInterval) continue
                  if (currentInterval.start < otherInterval.end && currentInterval.end > otherInterval.start) {
                    const canchaNombre = current.canchaId ? canchas.find((c: any) => c.id === current.canchaId)?.nombre : null
                    toast.error(canchaNombre
                      ? `La cancha ${canchaNombre} tiene horarios solapados el ${current.fecha}`
                      : `Hay partidos con horarios solapados el ${current.fecha}`)
                    return
                  }
                }
              }
              const oddWithoutDescanso = descansoObligatorio && !schedule?.descansoEquipoId
              if (oddWithoutDescanso) {
                toast.error("Selecciona qué equipo descansa antes de generar la jornada")
                return
              }
              // Validate no team is in both eliminatoria and regular slots
              const elimTeamIds = new Set<string>()
              for (const sl of slots) {
                if (sl.tipo !== 'eliminatoria') continue
                if (sl.equipoLocalId) elimTeamIds.add(sl.equipoLocalId)
                if (sl.equipoVisitanteId) elimTeamIds.add(sl.equipoVisitanteId)
              }
              const conflictTeam = slots.find((sl) => {
                if (sl.tipo === 'eliminatoria' || sl.tipo === 'amistoso') return false
                if (sl.equipoLocalId && elimTeamIds.has(sl.equipoLocalId)) return true
                if (sl.tipo !== 'complemento' && sl.equipoVisitanteId && elimTeamIds.has(sl.equipoVisitanteId)) return true
                return false
              })
              if (conflictTeam) {
                const nombre = divisionTeams.find((t) => t.id === conflictTeam.equipoLocalId || t.id === conflictTeam.equipoVisitanteId)?.nombre
                toast.error(`El equipo ${nombre ?? 'desconocido'} está en eliminatoria y partido regular`)
                return
              }
              if (schedule?.descansoEquipoId && elimTeamIds.has(schedule.descansoEquipoId)) {
                toast.error("El equipo seleccionado para descansar está en eliminatoria")
                return
              }
              const incompleteAmistoso = !playoffMode && slots.find((s) => s.tipo === 'amistoso' && (!s.equipoLocalId || !s.equipoVisitanteId))
              if (incompleteAmistoso) {
                toast.error("Asigna ambos equipos al partido amistoso antes de generar la jornada")
                return
              }
              const incompleteComplemento = slots.find((s) => s.tipo === 'complemento' && (!s.equipoLocalId || !s.equipoVisitanteId))
              if (incompleteComplemento) {
                if (!incompleteComplemento.equipoLocalId && !incompleteComplemento.equipoVisitanteId) toast.error("Asigna ambos equipos del partido de complemento antes de generar la jornada")
                else if (!incompleteComplemento.equipoLocalId) toast.error("Asigna el equipo que gana puntos en el partido de complemento")
                else toast.error("Asigna el equipo que repetirá partido sin puntos en el complemento")
                return
              }
              onGenerateJornada()
            }}
            disabled={generating || isGeneratingJornada}
            style={{ backgroundColor: Palette.cyan, borderRadius: Radius.md, paddingVertical: Pad.md, alignItems: "center", opacity: generating || isGeneratingJornada ? 0.6 : 1 }}
          >
            <Text style={{ color: Palette.onAccent, fontSize: 15, fontFamily: Fonts.semiBold }}>
              {generating || isGeneratingJornada ? "Generando..." : "Generar jornada"}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  )

  const modals = (
    <>
      <TeamPickerModal
        visible={!!pickingSlot}
        pickingSlot={pickingSlot}
        slots={multipleCourts && timePickerSlot
          ? slots.filter((slot) => slot.id === timePickerSlot.id || (!!timePickerSlot.canchaId && slot.canchaId === timePickerSlot.canchaId))
          : slots}
        assignedTeams={pickerTeams}
        onSelectTeam={handleSelectTeam}
        onClearTeam={(slotId, side) => {
          const slot = slots.find((s) => s.id === slotId)
          if (!slot) return
          if (side === "local") setSlotTeams(divisionId!, slotId, undefined, slot.equipoVisitanteId)
          else setSlotTeams(divisionId!, slotId, slot.equipoLocalId, undefined)
        }}
        onClose={() => setPickingSlot(null)}
      />
      <TimePickerModal
        visible={!!timePickerSlot}
        currentSlotId={timePickerSlot?.id ?? ""}
        currentCanchaId={timePickerSlot?.canchaId}
        fecha={timePickerSlot?.fecha ?? ""}
        horarioPartido={horarioFor(timePickerSlot?.canchaId)}
        duracionPartido={division?.duracionPartido ?? 60}
        descanso={division?.descanso ?? 0}
        slots={slots}
        onSelectTime={handleSelectTime}
        onClose={() => setTimePickerSlot(null)}
      />

      <AppBottomSheetModal visible={!!dayPickerSlot} onClose={() => setDayPickerSlot(null)} title="Cambiar día" snapPoints={["55%"]}>
        <View>
          {weekDates.map((fecha) => {
            const tomorrow = new Date()
            tomorrow.setDate(tomorrow.getDate() + 1)
            tomorrow.setHours(0, 0, 0, 0)
            const targetDate = localDateFromString(fecha)
            const isCurrent = dayPickerSlot?.fecha === fecha
            const isPast = weekly ? fecha < minimum : targetDate < tomorrow
            const available = dayOptionsFor(fecha)
            // Only look at other courts once the slot's own court has no room left that day.
            const fallback = !isCurrent && !isPast && available.length === 0 ? dayPlacementFor(fecha) : null
            const fallbackCourt = fallback ? canchas.find((court) => court.id === fallback.canchaId)?.nombre ?? "otra cancha" : null
            const disabled = isCurrent || isPast || (available.length === 0 && !fallback)
            const status = isCurrent
              ? "Día actual"
              : isPast
              ? "Día pasado"
              : available.length > 0
              ? `${available.length} horarios disponibles`
              : fallback
              ? dayPickerSlot?.canchaId
                ? `Tu cancha está llena · ${fallbackCourt} ${fallback.horaInicio}`
                : `Se asignará ${fallbackCourt} · ${fallback.horaInicio}`
              : "Sin horarios disponibles"
            return (
              <TouchableOpacity
                key={fecha}
                disabled={disabled}
                onPress={() => handleSelectDay(fecha)}
                style={{
                  backgroundColor: Palette.surfaceLight,
                  borderRadius: Radius.md,
                  borderWidth: 1,
                  borderColor: isCurrent ? Palette.cyan : fallback ? Palette.warning : Palette.border,
                  padding: Pad.md,
                  marginBottom: Gap.sm,
                  opacity: disabled && !isCurrent ? 0.45 : 1,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: Gap.md,
                }}
              >
                <MaterialIcons
                  name={fallback ? "swap-horiz" : "calendar-today"}
                  size={20}
                  color={isCurrent ? Palette.cyan : fallback ? Palette.warning : Palette.textSecondary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>{formatFechaFull(fecha)}</Text>
                  <Text style={{ color: isCurrent ? Palette.cyan : fallback ? Palette.warning : Palette.textMuted, fontSize: 12, fontFamily: Fonts.sans, marginTop: 2 }}>{status}</Text>
                </View>
              </TouchableOpacity>
            )
          })}
        </View>
      </AppBottomSheetModal>

      <ConfirmationModal
        visible={!!pendingCourtMove}
        title={pendingCourtMove?.slot.canchaId ? "Tu cancha está llena ese día" : "Este partido no tiene cancha"}
        message={pendingCourtMove
          ? `¿Mover el partido a la ${pendingCourtMove.courtName} a las ${pendingCourtMove.placement.horaInicio}?`
          : ""}
        highlightText={pendingCourtMove?.courtName}
        confirmLabel="Mover"
        cancelLabel="Cancelar"
        variant="default"
        onConfirm={() => {
          if (!pendingCourtMove) return
          applyDayMove(pendingCourtMove.slot, pendingCourtMove.fecha, pendingCourtMove.placement)
          setPendingCourtMove(null)
        }}
        onClose={() => {
          // Reopen the day sheet exactly as it was — nothing has been mutated.
          if (pendingCourtMove) setDayPickerSlot(pendingCourtMove.slot)
          setPendingCourtMove(null)
        }}
      />

      <AppBottomSheetModal visible={showDescansoPicker} onClose={() => setShowDescansoPicker(false)} title="Equipo que descansa" snapPoints={["70%"]}>
        <View>
          <TouchableOpacity
            onPress={() => { setDescansoEquipoId(divisionId!, undefined); setShowDescansoPicker(false) }}
            style={{ backgroundColor: Palette.danger, borderRadius: Radius.md, padding: Pad.md, alignItems: "center", marginBottom: Gap.sm }}
          >
            <Text style={{ color: Palette.text, fontWeight: "600", fontSize: 14 }}>Ninguno (automático)</Text>
          </TouchableOpacity>
          {assignedTeams.map((t) => (
            <TouchableOpacity
              key={t.id}
              onPress={() => { setDescansoEquipoId(divisionId!, t.id); setShowDescansoPicker(false) }}
              style={{
                backgroundColor: schedule?.descansoEquipoId === t.id ? Palette.cyan : Palette.surfaceLight,
                borderRadius: Radius.md,
                padding: Pad.md,
                marginBottom: Gap.sm,
              }}
            >
              <Text style={{ color: schedule?.descansoEquipoId === t.id ? Palette.onAccent : Palette.text, fontWeight: "600", fontSize: 14 }}>{t.nombre}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity onPress={() => setShowDescansoPicker(false)} style={{ paddingVertical: Pad.md, alignItems: "center" }}>
            <Text style={{ color: Palette.textMuted, fontWeight: "600", fontSize: 14 }}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </AppBottomSheetModal>

      <AppBottomSheetModal
        visible={showCanchaPicker && canchaPickerSlotId !== null}
        onClose={() => setCanchaPickerSlotId(null)}
        title="Seleccionar cancha"
        snapPoints={["50%"]}
      >
        <View>
          {(() => {
            const pickerSlot = activeSlots.find((slot) => slot.id === canchaPickerSlotId)
            return visibleCourts.map((c) => {
              // Keeps the slot's hour when it is free on that court, otherwise the earliest one.
              const landing = pickerSlot
                ? timeForCourt(
                    pickerSlot,
                    c.id,
                    activeSlots,
                    horarioFor,
                    division?.duracionPartido ?? 60,
                    division?.descanso ?? 0,
                    (fecha) => courtPickerBlockedFor(c.id, fecha),
                    { candidateDates: courtMoveDates, diasPartido: diasFor },
                  )
                : null
              const isCurrent = pickerSlot?.canchaId === c.id
              // Shown but blocked rather than hidden: a slot already sitting on an unconfigured
              // court still needs this sheet to move out of it.
              const notConfigured = !courtSchedules.has(c.id)
              const movesDay = !!landing && landing.fecha !== pickerSlot?.fecha
              const movesTime = !!landing && landing.horaInicio !== pickerSlot?.horaInicio
              const disabled = isCurrent || notConfigured || !landing
              const suffix = isCurrent
                ? " · Actual"
                : notConfigured
                ? " · No configurada"
                : !landing
                ? " · Sin horarios"
                : movesDay
                ? ` · ${DIA_NOMBRES[getDayOfWeek(landing.fecha)]} ${landing.horaInicio}`
                : movesTime ? ` · ${landing.horaInicio}` : ""
              return (
                <TouchableOpacity
                  key={c.id}
                  disabled={disabled}
                  onPress={() => {
                    setSlotCancha(divisionId!, canchaPickerSlotId!, c.id, landing!)
                    // Sin esto el partido queda fuera de la vista si cambió de día.
                    setExpandedDay(landing!.fecha)
                    setCanchaPickerSlotId(null)
                  }}
                  style={{
                    backgroundColor: Palette.surfaceLight,
                    borderRadius: Radius.md,
                    padding: Pad.md,
                    marginBottom: Gap.sm,
                    borderWidth: 1,
                    borderColor: isCurrent ? Palette.cyan : (movesDay || movesTime) && !notConfigured ? Palette.warning : Palette.border,
                    opacity: notConfigured || !landing ? 0.45 : 1,
                  }}
                >
                  <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>
                    {c.nombre}
                    <Text style={{ color: (movesDay || movesTime) && !notConfigured ? Palette.warning : Palette.textMuted }}>{suffix}</Text>
                  </Text>
                </TouchableOpacity>
              )
            })
          })()}
          <TouchableOpacity onPress={() => setCanchaPickerSlotId(null)} style={{ paddingVertical: Pad.md, alignItems: "center" }}>
            <Text style={{ color: Palette.textMuted, fontSize: 14, fontFamily: Fonts.sans }}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </AppBottomSheetModal>

      <AppBottomSheetModal
        visible={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Información de slots"
        snapPoints={["80%"]}
      >
        <View style={{ gap: Gap.sm }}>
          <Text style={{ color: Palette.text, fontSize: 15, fontFamily: Fonts.semiBold, marginBottom: Gap.micro }}>Tipos de partido</Text>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.md, borderLeftWidth: 4, borderLeftColor: Palette.cyan }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: `${Palette.cyan}30`, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="check-circle" size={18} color={Palette.cyan} />
            </View>
            <View style={{ flex: 1, gap: Gap.micro }}>
              <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>Regular</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>Ambos equipos suman puntos en la tabla general. Es el tipo por defecto.</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>La cantidad es fija: uno por cada par de equipos habilitados. No se agregan ni se borran a mano; para tener menos, deshabilita equipos.</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.md, borderLeftWidth: 4, borderLeftColor: Palette.success }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: Palette.success10, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="favorite" size={18} color={Palette.success} />
            </View>
            <View style={{ flex: 1, gap: Gap.micro }}>
              <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>Amistoso</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>Ningún equipo suma puntos en la tabla. Ideal para pruebas o fechas especiales.</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.md, borderLeftWidth: 4, borderLeftColor: Palette.warning }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: Palette.warning10, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="add-circle" size={18} color={Palette.warning} />
            </View>
            <View style={{ flex: 1, gap: Gap.micro }}>
              <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>Completar</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>Solo el equipo local suma puntos; el visitante no. Se usa con número impar de equipos.</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.md, borderLeftWidth: 4, borderLeftColor: Palette.playoff }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: Palette.playoff10, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="emoji-events" size={18} color={Palette.playoff} />
            </View>
            <View style={{ flex: 1, gap: Gap.micro }}>
              <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>Eliminatoria</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>Eliminación directa. Los slots se asignan automáticamente desde las rondas de playoff.</Text>
            </View>
          </View>

          <Text style={{ color: Palette.text, fontSize: 15, fontFamily: Fonts.semiBold, marginTop: Gap.md, marginBottom: Gap.micro }}>Acciones del slot</Text>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.md }}>
            <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: Palette.cyan10, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="access-time" size={18} color={Palette.cyan} />
            </View>
            <View style={{ flex: 1, gap: Gap.micro }}>
              <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>Cambiar hora</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>Selecciona otro horario válido y disponible dentro del rango configurado para la división.</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.md }}>
            <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: Palette.cyan10, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="calendar-today" size={17} color={Palette.cyan} />
            </View>
            <View style={{ flex: 1, gap: Gap.micro }}>
              <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>Cambiar día</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>Selecciona otro día configurado. Conserva la hora si está libre o usa la siguiente disponible.</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.md }}>
            <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: Palette.warning10, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="place" size={18} color={Palette.warning} />
            </View>
            <View style={{ flex: 1, gap: Gap.micro }}>
              <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>Cambiar cancha</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>Mueve el slot a otra cancha. Esta acción aparece cuando la liga usa múltiples canchas.</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.md }}>
            <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: Palette.danger10, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="delete-outline" size={18} color={Palette.danger} />
            </View>
            <View style={{ flex: 1, gap: Gap.micro }}>
              <Text style={{ color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold }}>Limpiar o eliminar</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>El primer toque limpia los equipos; vuelve a tocar para eliminar el slot. No aplica a eliminatorias.</Text>
            </View>
          </View>
        </View>
      </AppBottomSheetModal>
    </>
  )

  if (embedded) {
    return <>{content}{modals}</>
  }

  return (
    <View style={{ flex: 1, backgroundColor: Palette.black }}>
      <PullToRefresh
        onRefresh={handleRefresh}
        refreshing={refreshing}
        scrollRef={internalScrollRef}
        onScroll={(event) => { internalScrollOffsetRef.current = event.nativeEvent.contentOffset.y }}
      >
        <View style={{ padding: Pad.base, gap: Gap.md, paddingBottom: 48 }}>
          {content}
        </View>
      </PullToRefresh>
      {modals}
    </View>
  )
}
