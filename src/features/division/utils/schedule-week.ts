import { computeRefDateFromJornada, ensureUniqueSlotIds, slotOccupancyKey, type SlotCandidate, type TimeSlotConfig } from "@/stores/divisionSchedule"
import { toDateKeyInTimeZone } from "@/shared/utils/date-time"

// Calendar arithmetic on date keys, independent of the phone's UTC offset and DST.
export function shiftDate(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function weekBounds(today: string, lastStart?: string | null, initial?: string | null) {
  const start = initial?.split("T")[0]
  const earliest = !lastStart && start && start >= today ? start : shiftDate(today, 1)
  const afterLast = computeRefDateFromJornada(lastStart)
  const minimum = afterLast && afterLast > earliest ? afterLast : earliest
  const monday = shiftDate(minimum, -((new Date(minimum).getUTCDay() + 6) % 7))
  return { minimum, monday }
}

export function firstPlayableWeek(bounds: ReturnType<typeof weekBounds>, remaining: number, required: number) {
  return bounds.minimum > bounds.monday && remaining < Math.max(1, required)
    ? shiftDate(bounds.monday, 7)
    : bounds.monday
}

export function selectedWeek(first: string, context: string, choice?: { monday: string; context: string }) {
  return choice?.context === context && choice.monday > first ? choice.monday : first
}

export function leagueDay(instant: string, zone?: string) {
  return zone && instant.includes("T") ? toDateKeyInTimeZone(instant, zone) : instant.split("T")[0]
}

export function weekRange(monday: string) {
  // Include the edges of the week even when the league and the device have different offsets.
  return { inicio: `${shiftDate(monday, -1)}T00:00:00.000Z`, fin: `${shiftDate(monday, 8)}T00:00:00.000Z` }
}

/** Move fixtures as a group: reserve matching places before relocating expired ones. */
export function placeDraftWeek(
  previous: TimeSlotConfig[], monday: string, candidates: SlotCandidate[], requiredRegular: number,
) {
  const available = new Map(candidates.map((candidate) => [slotOccupancyKey(candidate), candidate]))
  const result = previous.map((slot) => {
    const offset = (new Date(slot.fecha).getUTCDay() + 6) % 7
    const moved = { ...slot, fecha: shiftDate(monday, Number.isFinite(offset) ? offset : 0) }
    const key = slotOccupancyKey(moved)
    const match = available.get(key)
    if (!match) return undefined
    available.delete(key)
    return { ...moved, ...match }
  })
  const unused = [...available.values()]
  const slots: TimeSlotConfig[] = []
  for (const [index, slot] of previous.entries()) {
    const match = result[index]
    if (match) {
      slots.push(match)
      continue
    }
    const sameTime = unused.findIndex((item) => item.horaInicio === slot.horaInicio && item.canchaId === slot.canchaId)
    const [replacement] = unused.splice(Math.max(0, sameTime), 1)
    if (!replacement) return null
    slots.push({ ...slot, ...replacement })
  }
  const regular = slots.filter((slot) => !slot.tipo || slot.tipo === "regular").length
  if (requiredRegular - regular > unused.length) return null
  for (const candidate of unused.slice(0, Math.max(0, requiredRegular - regular))) {
    slots.push({ ...candidate, id: `slot-${slots.length}`, tipo: "regular" })
  }
  return ensureUniqueSlotIds(slots)
}
