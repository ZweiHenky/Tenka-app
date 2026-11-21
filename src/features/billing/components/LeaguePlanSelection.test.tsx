// @vitest-environment jsdom
import { createElement } from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import LeaguePlanSelection from "./LeaguePlanSelection"
import type { LeagueManagementPlan } from "../ad-free"

const mocks = vi.hoisted(() => ({ select: vi.fn(), success: vi.fn(), error: vi.fn() }))
vi.mock("react-native", () => ({
  View: ({ children }: any) => createElement("div", {}, children),
  Text: ({ children }: any) => createElement("span", {}, children),
  Pressable: ({ children, onPress, disabled, accessibilityRole, accessibilityState }: any) => createElement("button", {
    onClick: onPress, disabled, role: accessibilityRole,
    "aria-checked": accessibilityState?.checked ?? accessibilityState?.selected,
  }, children),
}))
vi.mock("@/constants/theme", () => ({ Fonts: {}, Gap: {}, Pad: {}, Radius: {}, usePalette: () => ({}) }))
vi.mock("@/shared/components/Toast", () => ({ useToast: () => ({ success: mocks.success, error: mocks.error }) }))
vi.mock("../ad-free", () => ({ adFreeApi: { select: mocks.select }, adFreeKey: (userId: string) => ["billing", "ad-free", userId] }))

const plan: LeagueManagementPlan = {
  code: "FREE", selectedLeagueId: "l1", freeDivisionIds: ["d1", "d2", "d3"], selectionVersion: 7, selectionRequired: false, paidUntil: null,
  leagues: [
    { id: "l1", nombre: "Liga uno", divisiones: [1, 2, 3, 4].map((n) => ({ id: `d${n}`, nombre: `División ${n}` })) },
    { id: "l2", nombre: "Liga dos", divisiones: [{ id: "d5", nombre: "División otra" }] },
  ],
}
function setup(selection = plan) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  const invalidate = vi.spyOn(client, "invalidateQueries")
  render(<QueryClientProvider client={client}><LeaguePlanSelection userId="owner" plan={selection} /></QueryClientProvider>)
  return { invalidate }
}
describe("league plan selection editor", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.select.mockResolvedValue({}) })

  it("caps the free selection at three and saves exact IDs with its revision", async () => {
    const { invalidate } = setup()
    fireEvent.click(screen.getByRole("button", { name: "Cambiar selección" }))
    const fourth = screen.getByRole("checkbox", { name: /División 4/ }) as HTMLButtonElement
    expect(fourth.disabled).toBe(true)
    fireEvent.click(screen.getByRole("checkbox", { name: /División 1/ }))
    fireEvent.click(fourth)
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
    await waitFor(() => expect(mocks.success).toHaveBeenCalled())
    expect(mocks.select).toHaveBeenCalledWith({ leagueId: "l1", freeDivisionIds: ["d2", "d3", "d4"], expectedVersion: 7 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["division"] })
  })

  it("clears divisions when choosing another league and requires a valid new selection", async () => {
    setup()
    fireEvent.click(screen.getByRole("button", { name: "Cambiar selección" }))
    fireEvent.click(screen.getByRole("radio", { name: /Liga dos/ }))
    expect((screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole("checkbox", { name: /División otra/ }))
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
    await waitFor(() => expect(mocks.select).toHaveBeenCalledWith({ leagueId: "l2", freeDivisionIds: ["d5"], expectedVersion: 7 }))
  })

  it("disables unchanged saves and discards edits on cancel", () => {
    setup()
    expect(screen.queryByRole("checkbox")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Cambiar selección" }))
    expect((screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole("checkbox", { name: /División 1/ }))
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    fireEvent.click(screen.getByRole("button", { name: "Cambiar selección" }))
    expect(screen.getByRole("checkbox", { name: /División 1/ }).getAttribute("aria-checked")).toBe("true")
    expect(mocks.select).not.toHaveBeenCalled()
  })

  it("keeps the draft available after a failed save", async () => {
    mocks.select.mockRejectedValue(new Error("offline"))
    setup()
    fireEvent.click(screen.getByRole("button", { name: "Cambiar selección" }))
    fireEvent.click(screen.getByRole("checkbox", { name: /División 1/ }))
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
    await waitFor(() => expect(mocks.error).toHaveBeenCalled())
    expect(screen.getByRole("checkbox", { name: /División 1/ }).getAttribute("aria-checked")).toBe("false")
    expect((screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement).disabled).toBe(false)
  })

  it("opens required selections and saves even when the existing draft is unchanged", async () => {
    setup({ ...plan, selectionRequired: true })
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
    await waitFor(() => expect(mocks.select).toHaveBeenCalledWith({ leagueId: "l1", freeDivisionIds: ["d1", "d2", "d3"], expectedVersion: 7 }))
  })

  it("keeps paid backup choices secondary and preserves a draft when tapping the same league", () => {
    setup({ ...plan, code: "PLAN_1" })
    fireEvent.click(screen.getByRole("button", { name: "Cambiar selección" }))
    expect(screen.queryByRole("checkbox")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /Elegir divisiones de respaldo/ }))
    fireEvent.click(screen.getByRole("checkbox", { name: /División 1/ }))
    fireEvent.click(screen.getByRole("radio", { name: /Liga uno/ }))
    expect(screen.getByRole("checkbox", { name: /División 1/ }).getAttribute("aria-checked")).toBe("false")
  })
})
