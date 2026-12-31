import { beforeEach, describe, expect, it, vi } from "vitest"
import { jugadorApi } from "./jugadores"

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }))
vi.mock("@/infrastructure/api/client", () => ({ api: mocks }))

describe("private player identity requests", () => {
  beforeEach(() => vi.resetAllMocks())
  it.each([[null, false], ["incorrecto", false], ["5512345678", true]])("interpreta respuestas anteriores sin retener datos privados %#", async (telefono, registered) => {
    mocks.get.mockResolvedValue({ data: { data: { id: "player", telefono, curpRegistradaEn: "2026-01-01", userId: "owner" } } })
    const profile = await jugadorApi.getMe()
    expect(profile).toMatchObject({ id: "player", telefono: null, telefonoRegistrado: registered })
    expect(profile).not.toHaveProperty("curpRegistradaEn")
    expect(profile).not.toHaveProperty("userId")
  })
  it("removes phone-bearing Axios requests from cached mutation errors", async () => {
    const config = { data: JSON.stringify({ telefono: "5512345678" }) }
    const error = Object.assign(new Error("El teléfono ya está registrado"), { config, request: { body: config.data }, response: { status: 409, config, request: { body: config.data } } })
    mocks.patch.mockRejectedValue(error)
    await expect(jugadorApi.updateMe({ telefono: "5512345678" })).rejects.toThrow("El teléfono ya está registrado")
    expect(JSON.stringify(error)).not.toContain("5512345678")
    expect(error.config.data).toBeUndefined()
    expect(error).not.toHaveProperty("request")
    expect(error.response).not.toHaveProperty("request")
  })
  it("looks up only the public code, never a phone", async () => {
    mocks.post.mockResolvedValue({ data: { data: { id: "player-1" } } })
    await jugadorApi.findForTeam("team-1", "0123456789ABCDEF0123456789ABCDEF")
    expect(mocks.post).toHaveBeenCalledWith("/api/jugadores/equipo/team-1/buscar", { codigo: "0123456789ABCDEF0123456789ABCDEF" })
  })
})
