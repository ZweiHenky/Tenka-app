// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { EquipoResponse } from "@/features/team/api/teams"
import { useDivisionScanner } from "./useDivisionScanner"

const mocks = vi.hoisted(() => ({
  pick: vi.fn(), scan: vi.fn(), getTeam: vi.fn(), assign: vi.fn(), replace: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock("expo-camera", () => ({ scanFromURLAsync: mocks.scan }))
vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: mocks.pick }))
vi.mock("@/features/team/api/teams", () => ({ teamApi: { getById: mocks.getTeam } }))
vi.mock("@/shared/components/Toast", () => ({ useToast: () => mocks.toast }))
vi.mock("@/features/division-equipo/hooks/useDivisionEquipo", () => ({
  useAssignTeam: () => ({ mutate: mocks.assign, isPending: false }),
  useReplaceTeam: () => ({ mutate: mocks.replace, isPending: false }),
}))

const source = { id: "old-team", nombre: "Actual" } as EquipoResponse
const target = { id: "new-team", nombre: "Nuevo" } as EquipoResponse
const link = {
  divisionId: "division",
  equipoId: "team",
  equipo: { id: "team", nombre: "Equipo", logo: null, codigo: "TEAM", esPropio: false },
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.pick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///qr.png" }] })
  mocks.scan.mockResolvedValue([{ data: target.id }])
  mocks.getTeam.mockResolvedValue(target)
})

describe("division QR camera flow", () => {
  it("rejects an empty QR without requesting the team list route", async () => {
    const { result } = renderHook(() => useDivisionScanner("division", []))
    await act(async () => { await result.current.handleBarcodeScanned({ data: "   " } as never) })
    expect(result.current.scannerError).toBe("El código QR no contiene un equipo válido")
    expect(mocks.getTeam).not.toHaveBeenCalled()
    expect(mocks.assign).not.toHaveBeenCalled()
  })

  it("reports an unknown QR and unlocks scanning on retry", async () => {
    mocks.getTeam.mockRejectedValueOnce({ response: { status: 404 } }).mockResolvedValueOnce(link.equipo)
    const { result } = renderHook(() => useDivisionScanner("division", []))
    await act(async () => { await result.current.handleBarcodeScanned({ data: "unknown" } as never) })
    expect(result.current.scannerError).toBe("No se encontró ningún equipo con ese código")
    await act(async () => { await result.current.handleBarcodeScanned({ data: "team" } as never) })
    expect(mocks.assign).not.toHaveBeenCalled()
    act(() => { result.current.handleScannerRetry() })
    await act(async () => { await result.current.handleBarcodeScanned({ data: "team" } as never) })
    expect(mocks.assign).toHaveBeenCalledOnce()
  })

  it("reports when the scanned team is already assigned", async () => {
    const { result } = renderHook(() => useDivisionScanner("division", [link]))
    await act(async () => { await result.current.handleBarcodeScanned({ data: "team" } as never) })
    expect(result.current.scannerError).toBe('"Equipo" ya está en esta división')
    expect(mocks.assign).not.toHaveBeenCalled()
    expect(mocks.getTeam).not.toHaveBeenCalled()
  })

  it("assigns a valid team, closes the scanner and forwards mutation feedback", async () => {
    mocks.getTeam.mockResolvedValue(link.equipo)
    const { result } = renderHook(() => useDivisionScanner("division", []))
    act(() => { result.current.handleScannerOpen() })
    expect(result.current.scannerOpen).toBe(true)
    await act(async () => { await result.current.handleBarcodeScanned({ data: " team " } as never) })
    expect(mocks.assign).toHaveBeenCalledWith(
      { divisionId: "division", equipoId: "team" },
      expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }),
    )
    expect(result.current.scannerOpen).toBe(false)
    const callbacks = mocks.assign.mock.calls[0][1]
    act(() => { callbacks.onSuccess() })
    act(() => { callbacks.onError(new Error("falló")) })
    expect(mocks.toast.success).toHaveBeenCalledWith("Equipo asignado")
    expect(mocks.toast.error).toHaveBeenCalledWith("falló")
  })

  it("stages a valid replacement without mutating until confirmation", async () => {
    const { result } = renderHook(() => useDivisionScanner("division", [link]))
    act(() => { result.current.handleScannerOpen(link.equipo) })
    await act(async () => { await result.current.handleBarcodeScanned({ data: target.id } as never) })
    expect(result.current.scannerOpen).toBe(false)
    expect(result.current.pendingReplacement).toEqual({ source: link.equipo, target })
    expect(mocks.assign).not.toHaveBeenCalled()
    expect(mocks.replace).not.toHaveBeenCalled()
    act(() => { result.current.confirmReplacement() })
    expect(mocks.replace).toHaveBeenCalledWith(
      { divisionId: "division", equipoActualId: "team", equipoNuevoId: target.id },
      expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) }),
    )
  })

  it("rejects the replacement source and any team already in the division", async () => {
    const otherLink = { ...link, equipoId: "other", equipo: { ...link.equipo, id: "other", nombre: "Otro" } }
    const { result } = renderHook(() => useDivisionScanner("division", [link, otherLink]))
    act(() => { result.current.handleScannerOpen(link.equipo) })
    await act(async () => { await result.current.handleBarcodeScanned({ data: "team" } as never) })
    expect(result.current.scannerError).toBe('"Equipo" es el equipo que se reemplazará')
    act(() => { result.current.handleScannerRetry() })
    await act(async () => { await result.current.handleBarcodeScanned({ data: "other" } as never) })
    expect(result.current.scannerError).toBe('"Otro" ya está en esta división')
    expect(mocks.getTeam).not.toHaveBeenCalled()
  })

  it("clears staged replacement data when confirmation is cancelled", async () => {
    const { result } = renderHook(() => useDivisionScanner("division", [link]))
    act(() => { result.current.handleScannerOpen(link.equipo) })
    await act(async () => { await result.current.handleBarcodeScanned({ data: target.id } as never) })
    act(() => { result.current.cancelReplacement() })
    expect(result.current.pendingReplacement).toBeNull()
    expect(result.current.scannerMode).toBe("assign")
    expect(mocks.replace).not.toHaveBeenCalled()
  })
})

describe("division QR gallery flow", () => {
  it("assigns a team using the QR from the selected image", async () => {
    const { result } = renderHook(() => useDivisionScanner("division", []))
    await act(async () => { expect(await result.current.handleGalleryOpen()).toBe(true) })
    expect(mocks.scan).toHaveBeenCalledWith("file:///qr.png", ["qr"])
    expect(mocks.assign).toHaveBeenCalledWith({ divisionId: "division", equipoId: target.id }, expect.any(Object))
    expect(result.current.scannerOpen).toBe(false)
  })

  it("retains the selected replacement source and waits for confirmation", async () => {
    const { result } = renderHook(() => useDivisionScanner("division", []))
    await act(async () => { await result.current.handleGalleryOpen(source) })
    expect(result.current.pendingReplacement).toEqual({ source, target })
    expect(mocks.assign).not.toHaveBeenCalled()
    expect(mocks.replace).not.toHaveBeenCalled()
    act(() => result.current.confirmReplacement())
    expect(mocks.replace).toHaveBeenCalledWith({ divisionId: "division", equipoActualId: source.id, equipoNuevoId: target.id }, expect.any(Object))
  })

  it("returns quietly on picker cancellation", async () => {
    mocks.pick.mockResolvedValue({ canceled: true, assets: null })
    const { result } = renderHook(() => useDivisionScanner("division", []))
    await act(async () => { expect(await result.current.handleGalleryOpen()).toBe(false) })
    expect(result.current.scannerError).toBe("")
    expect(mocks.scan).not.toHaveBeenCalled()
  })

  it.each([
    { codes: [], message: "No se encontró un QR legible" },
    { codes: [{ data: "one" }, { data: "two" }], message: "varios códigos QR" },
  ])("rejects images without an unambiguous QR: $message", async ({ codes, message }) => {
    mocks.scan.mockResolvedValue(codes)
    const { result } = renderHook(() => useDivisionScanner("division", []))
    await act(async () => { expect(await result.current.handleGalleryOpen()).toBe(false) })
    expect(result.current.scannerError).toContain(message)
    expect(mocks.getTeam).not.toHaveBeenCalled()
    expect(mocks.assign).not.toHaveBeenCalled()
  })

  it("can retry with another image after rejecting the replacement source itself", async () => {
    mocks.scan.mockResolvedValueOnce([{ data: source.id }])
    const { result } = renderHook(() => useDivisionScanner("division", []))
    await act(async () => { await result.current.handleGalleryOpen(source) })
    expect(result.current.scannerError).toContain("es el equipo que se reemplazará")
    await act(async () => { expect(await result.current.handleGalleryOpen(source)).toBe(true) })
    expect(result.current.scannerError).toBe("")
    expect(result.current.pendingReplacement).toEqual({ source, target })
  })

  it("ignores validation completed after the flow was closed", async () => {
    let resolveTeam!: (team: EquipoResponse) => void
    mocks.getTeam.mockImplementation(() => new Promise((resolve) => { resolveTeam = resolve }))
    const { result } = renderHook(() => useDivisionScanner("division", []))
    let reading!: Promise<boolean>
    await act(async () => { reading = result.current.handleGalleryOpen() })
    act(() => result.current.handleScannerClose())
    await act(async () => { resolveTeam(target); await reading })
    expect(mocks.assign).not.toHaveBeenCalled()
    expect(result.current.pendingReplacement).toBeNull()
  })
})
