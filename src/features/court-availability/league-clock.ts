import type { CourtAvailability } from "./api/courtAvailability"

// The planner parses draft slots as local wall times. Compare reservations on
// the same clock without mutating the UTC instants held in the query cache.
export function onLeagueClock(data: CourtAvailability, timeZone?: string): CourtAvailability {
  if (!timeZone || !data.ocupaciones.length || timeZone === Intl.DateTimeFormat().resolvedOptions().timeZone) return data
  const clock = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  })
  function localTime(iso: string) {
    const parts = Object.fromEntries(clock.formatToParts(new Date(iso)).map((part) => [part.type, part.value]))
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`
  }
  return {
    ...data,
    ocupaciones: data.ocupaciones.map((item) => ({ ...item, fecha: localTime(item.fecha), fechaFin: localTime(item.fechaFin) })),
  }
}
