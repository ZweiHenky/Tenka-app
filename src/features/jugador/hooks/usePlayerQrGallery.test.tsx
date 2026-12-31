// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { usePlayerQrGallery } from "./usePlayerQrGallery"

const mocks = vi.hoisted(() => ({ pick: vi.fn(), scan: vi.fn(), read: vi.fn(), error: vi.fn() }))
vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: mocks.pick }))
vi.mock("expo-camera", () => ({ scanFromURLAsync: mocks.scan }))
const code = "ABCDEF0123456789ABCDEF0123456789"
const setup = () => renderHook(() => usePlayerQrGallery({ onRead: mocks.read, onError: mocks.error }))

describe("player QR gallery", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.pick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///player-qr.png" }] })
    mocks.scan.mockResolvedValue([{ data: `tenka:jugador:${code}` }])
    mocks.read.mockResolvedValue(undefined)
  })

  it("reads the selected QR and sends only the validated player code to the search flow", async () => {
    const { result } = setup()
    await act(async () => { await result.current.open() })
    expect(mocks.pick).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ["images"], allowsEditing: false }))
    expect(mocks.scan).toHaveBeenCalledWith("file:///player-qr.png", ["qr"])
    expect(mocks.read).toHaveBeenCalledExactlyOnceWith(code)
    expect(result.current.busy).toBe(false)
  })

  it("treats canceling the system picker as a no-op", async () => {
    mocks.pick.mockResolvedValue({ canceled: true, assets: null })
    const { result } = setup()
    await act(async () => { await result.current.open() })
    expect(mocks.scan).not.toHaveBeenCalled()
    expect(mocks.read).not.toHaveBeenCalled()
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith("")
  })

  it.each([
    [[], "No se encontró un QR legible"],
    [[{ data: "tenka:equipo:123" }], "no contiene un código de jugador válido"],
    [[{ data: `tenka:jugador:${code}` }, { data: "another-qr" }], "varios códigos QR"],
  ])("rejects unreadable, unrelated or ambiguous images", async (scanned, message) => {
    mocks.scan.mockResolvedValue(scanned)
    const { result } = setup()
    await act(async () => { await result.current.open() })
    expect(mocks.read).not.toHaveBeenCalled()
    expect(mocks.error).toHaveBeenLastCalledWith(expect.stringContaining(message))
    expect(result.current.busy).toBe(false)
  })

  it("allows retry after a gallery failure", async () => {
    mocks.pick.mockRejectedValueOnce(new Error("picker unavailable"))
    const { result } = setup()
    await act(async () => { await result.current.open() })
    expect(mocks.error).toHaveBeenLastCalledWith(expect.stringContaining("No se pudo abrir o leer"))
    await act(async () => { await result.current.open() })
    expect(mocks.read).toHaveBeenCalledExactlyOnceWith(code)
  })

  it("prevents duplicate pickers and ignores the result after closing the search", async () => {
    let finish!: (value: unknown) => void
    mocks.pick.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const { result } = setup()
    let pending!: Promise<void>
    act(() => { pending = result.current.open(); void result.current.open() })
    expect(result.current.busy).toBe(true)
    expect(mocks.pick).toHaveBeenCalledOnce()
    act(() => { result.current.cancel() })
    await act(async () => {
      finish({ canceled: false, assets: [{ uri: "file:///player-qr.png" }] })
      await pending
    })
    expect(mocks.scan).not.toHaveBeenCalled()
    expect(mocks.read).not.toHaveBeenCalled()
    expect(result.current.busy).toBe(false)
  })

  it("ignores a QR decode that completes after the component unmounts", async () => {
    let finish!: (value: unknown) => void
    mocks.scan.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const { result, unmount } = setup()
    let pending!: Promise<void>
    await act(async () => { pending = result.current.open(); await Promise.resolve() })
    unmount()
    await act(async () => { finish([{ data: `tenka:jugador:${code}` }]); await pending })
    expect(mocks.read).not.toHaveBeenCalled()
  })
})
