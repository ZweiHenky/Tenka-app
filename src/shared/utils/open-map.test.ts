import { beforeEach, describe, expect, it, vi } from "vitest"
import { openMap } from "./open-map"

const native = vi.hoisted(() => ({
  alert: vi.fn(), openURL: vi.fn(), platform: { OS: "ios" },
}))
vi.mock("react-native", () => ({
  Alert: { alert: native.alert }, Linking: { openURL: native.openURL }, Platform: native.platform,
}))

describe("Cómo llegar", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    native.platform.OS = "ios"
    native.openURL.mockResolvedValue(undefined)
  })

  it("espera una elección en iOS y envía a Apple Maps solo el destino", () => {
    openMap({ lat: 0, lng: -99.2 }, "Estadio")
    const options = native.alert.mock.calls[0][2]
    expect(options.map((o: { text: string }) => o.text)).toEqual(["Apple Maps", "Google Maps", "Cancelar"])
    expect(options[2].style).toBe("cancel")
    expect(native.openURL).not.toHaveBeenCalled()
    options[0].onPress()
    expect(native.openURL).toHaveBeenCalledWith("https://maps.apple.com/?daddr=0%2C-99.2")
  })

  it.each([0, 1])("codifica la dirección al faltar coordenadas válidas, opción %i", (option) => {
    openMap({ lat: 95, lng: 0 }, "Cancha #2 & Norte")
    native.alert.mock.calls[0][2][option].onPress()
    const url = new URL(native.openURL.mock.calls[0][0])
    expect(url.hostname).toBe(option ? "maps.google.com" : "maps.apple.com")
    expect(url.searchParams.get(option ? "q" : "daddr")).toBe("Cancha #2 & Norte")
  })

  it("mantiene la apertura directa en Android y avisa si falla", async () => {
    native.platform.OS = "android"
    native.openURL.mockRejectedValueOnce(new Error())
    openMap(null, "Centro")
    expect(native.openURL).toHaveBeenCalledWith("https://maps.google.com/maps?q=Centro")
    await vi.waitFor(() => expect(native.alert).toHaveBeenCalledWith("No se pudo abrir el mapa", expect.any(String)))
  })
})
