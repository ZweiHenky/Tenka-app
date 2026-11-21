import { describe, expect, it } from "vitest"
import { EMPTY_DIVISION_FORM, type DivisionFormState } from "./division-form"
import { copyCourtSchedule, courtScheduleSummary, formScheduleCapacity } from "./form-schedule-summary"

const courts = [{ id: "a", nombre: "Principal", activa: true }, { id: "b", nombre: "Anexa", activa: true }]
const form: DivisionFormState = {
  ...EMPTY_DIVISION_FORM, maxEquipos: "16", duracionPartido: "60", descanso: "10",
  diasPartido: "S", horarioPartido: "18:00 - 22:00",
}

describe("formScheduleCapacity", () => {
  it("calcula partidos completos sin exigir pausa después del último", () => {
    expect(formScheduleCapacity({ ...form, horarioPartido: "18:00 - 20:10" }, [], true)).toEqual({ weeklyMatches: 2, matchesPerRound: 8, insufficient: true })
  })
  it("suma rangos, días y canchas activas para el horario compartido", () => {
    const draft = { ...form, diasPartido: "S-D", horarioPartido: "08:00 - 10:10 / 18:00 - 20:10" }
    expect(formScheduleCapacity(draft, [...courts, { id: "c", nombre: "Inactiva", activa: false }], true))
      .toEqual({ weeklyMatches: 16, matchesPerRound: 8, insufficient: false })
  })
  it("solo cuenta días y rangos de canchas configuradas y activas", () => {
    const draft = { ...form, mismoHorarioTodasLasCanchas: false, porCancha: {
      a: { juega: true, diasPartido: "S", horarioPartido: "18:00 - 22:00" },
      b: { juega: false, diasPartido: "L-V", horarioPartido: "08:00 - 22:00" },
      c: { juega: true, diasPartido: "L-V", horarioPartido: "08:00 - 22:00" },
    } }
    expect(formScheduleCapacity(draft, [...courts, { id: "c", nombre: "Inactiva", activa: false }], true)?.weeklyMatches).toBe(3)
  })
  it("con cupo impar calcula el descanso y con eliminatoria no impone una jornada de liga", () => {
    expect(formScheduleCapacity({ ...form, maxEquipos: "15" }, courts, true)?.matchesPerRound).toBe(7)
    expect(formScheduleCapacity(form, [], false)).toEqual({ weeklyMatches: 3, matchesPerRound: null, insufficient: false })
  })
  it("no muestra un cálculo engañoso si falta configuración o hay rangos superpuestos", () => {
    for (const patch of [{ descanso: "" }, { duracionPartido: "0" }, { diasPartido: "" }, { horarioPartido: "" }, { horarioPartido: "18:00 - 20:00 / 19:00 - 22:00" }, { mismoHorarioTodasLasCanchas: false }]) {
      expect(formScheduleCapacity({ ...form, ...patch }, courts, true)).toBeNull()
    }
  })
  it("acepta cero de pausa y no depende de los campos de identidad", () => {
    expect(formScheduleCapacity({ ...form, descanso: "0", diasPartido: "L-V" }, [], true)?.weeklyMatches).toBe(20)
  })
})

describe("copyCourtSchedule", () => {
  const draft = { ...form, mismoHorarioTodasLasCanchas: false, porCancha: {
    a: { juega: true, diasPartido: "S-D", horarioPartido: "18:00 - 22:00" },
    b: { juega: true, diasPartido: "L", horarioPartido: "08:00 - 12:00" },
  } }
  it("copia días y rangos sin mutar la fuente, y permite ajustes independientes", () => {
    const copied = copyCourtSchedule(draft, "a", "b")
    expect(copied.porCancha.b).toEqual(draft.porCancha.a)
    expect(copied.porCancha.b).not.toBe(copied.porCancha.a)
    expect(draft.porCancha.b.diasPartido).toBe("L")
    expect(copied.porCancha.a).toBe(draft.porCancha.a)
    expect(copied.duracionPartido).toBe(draft.duracionPartido)
  })
  it("no activa una cancha apagada ni copia desde una cancha no configurada", () => {
    expect(copyCourtSchedule({ ...draft, porCancha: { ...draft.porCancha, b: { ...draft.porCancha.b, juega: false } } }, "a", "b").porCancha.b.juega).toBe(false)
    expect(copyCourtSchedule(draft, "missing", "b")).toBe(draft)
    expect(copyCourtSchedule(draft, "a", "a")).toBe(draft)
  })
})

describe("courtScheduleSummary", () => {
  it("resume los días reales, horario incompleto y canchas apagadas", () => {
    expect(courtScheduleSummary({ juega: true, diasPartido: "S", horarioPartido: "18:00 - 22:00" })).toBe("Sábado · 18:00 - 22:00")
    expect(courtScheduleSummary({ juega: true, diasPartido: "", horarioPartido: "" })).toBe("Horario por completar")
    expect(courtScheduleSummary({ juega: false, diasPartido: "S", horarioPartido: "18:00 - 22:00" })).toBe("No juega en esta cancha")
  })
})
