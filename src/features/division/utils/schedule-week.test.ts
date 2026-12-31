import { describe, it, expect, vi } from "vitest"
import { buildSlotCandidates, migrateDivisionScheduleState, useDivisionScheduleStore } from "@/stores/divisionSchedule"
import { firstPlayableWeek, leagueDay, placeDraftWeek, selectedWeek, shiftDate, weekBounds } from "./schedule-week"

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: vi.fn(), removeItem: vi.fn() },
}))

describe("Programación semanal de liga", () => {
  it("después de una pausa retoma el sábado que aún queda esta semana", () => {
    const bounds = weekBounds("2026-12-25", "2026-12-05")
    expect(bounds).toEqual({ minimum: "2026-12-26", monday: "2026-12-21" })
    expect(firstPlayableWeek(bounds, 3, 3)).toBe("2026-12-21")
    expect(firstPlayableWeek(bounds, 2, 3)).toBe("2026-12-28")
    expect(firstPlayableWeek(bounds, 0, 0)).toBe("2026-12-28")
  })

  it("respeta la semana posterior a la última jornada incluso si se genera por adelantado", () => {
    expect(weekBounds("2026-12-25", "2027-01-03", "2027-04-01")).toEqual({
      minimum: "2027-01-04", monday: "2027-01-04",
    })
  })

  it("descarta un inicio vencido, permite un inicio de hoy y respeta el futuro", () => {
    expect(weekBounds("2026-12-25", null, "2026-11-01").minimum).toBe("2026-12-26")
    expect(weekBounds("2026-12-25", null, "2026-12-25").minimum).toBe("2026-12-25")
    expect(weekBounds("2026-12-25", null, "2027-01-02").minimum).toBe("2027-01-02")
    expect(weekBounds("2026-12-27", null).monday).toBe("2026-12-28")
  })

  it("considera el día civil de la liga y cruza el cambio de año", () => {
    expect(leagueDay("2026-12-28T02:00:00.000Z", "America/Mexico_City")).toBe("2026-12-27")
    expect(shiftDate("2026-12-28", 7)).toBe("2027-01-04")
    expect(shiftDate("2027-01-04", -7)).toBe("2026-12-28")
  })

  it("conserva la selección en el borrador hasta generar, eliminar o vencer la semana", () => {
    const store = useDivisionScheduleStore.getState()
    const choice = { context: "j1", monday: "2027-01-04" }
    store.selectWeek("d1", choice)
    const persisted = migrateDivisionScheduleState({ schedules: useDivisionScheduleStore.getState().schedules })
    const saved = persisted.schedules.d1.weekChoice
    expect(selectedWeek("2026-12-28", "j1", saved)).toBe("2027-01-04")
    expect(selectedWeek("2026-12-28", "j2", saved)).toBe("2026-12-28")
    expect(selectedWeek("2027-01-11", "j1", saved)).toBe("2027-01-11")
    store.advanceSchedule("d1", "2027-01-09")
    expect(store.getSchedule("d1")?.weekChoice).toBeUndefined()
    store.selectWeek("d1", choice)
    store.syncSchedule("d1", null)
    expect(store.getSchedule("d1")?.weekChoice).toBeUndefined()
  })

  it("mantiene cruces, cancha y hora al mover la semana y recoloca solo los horarios vencidos u ocupados", () => {
    const courts = new Map([
      ["a", { diasPartido: "S", horarioPartido: "10:00 - 12:00" }],
      ["b", { diasPartido: "S", horarioPartido: "10:00 - 12:00" }],
    ])
    const grid = buildSlotCandidates(courts, "", "", 60, 0, new Date(2026, 11, 21), [], "2026-12-26")
    const fixtures = [
      { ...grid[0], id: "r", fecha: "2026-12-02", equipoLocalId: "1", equipoVisitanteId: "2" },
      { ...grid[0], id: "a", fecha: "2026-12-05", tipo: "amistoso" as const, equipoLocalId: "3" },
    ]
    const moved = placeDraftWeek(fixtures, "2026-12-21", grid, 1)!
    expect(moved[1]).toMatchObject({ ...fixtures[1], fecha: "2026-12-26" })
    expect(moved[0]).toMatchObject({ ...fixtures[0], fecha: "2026-12-26", canchaId: "b" })
    const booked = placeDraftWeek(fixtures, "2026-12-21", grid.slice(1), 1)!
    expect(booked.every((slot) => slot.canchaId !== "a" || slot.horaInicio !== "10:00")).toBe(true)
    expect(placeDraftWeek(fixtures, "2026-12-21", [], 1)).toBeNull()
  })
})
