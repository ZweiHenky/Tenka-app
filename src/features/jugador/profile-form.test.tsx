// @vitest-environment jsdom
import { createElement } from "react"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Jugador } from "@/domain/interfaces/player"
import MyProfileFormScreen from "@/app/(drawer)/my-profile/form"
import MyProfileScreen from "@/app/(drawer)/my-profile"
import PendingPhones from "./components/PendingPhones"
import { pendingTeamPhones } from "./utils/player-phone"
import PlayerProfileForm from "@/features/jugador/components/PlayerProfileForm"

const mocks = vi.hoisted(() => ({
  createMe: vi.fn(), updateMe: vi.fn(), getMe: vi.fn(), upload: vi.fn(), abandon: vi.fn(),
  createPlayer: vi.fn(), updatePlayer: vi.fn(),
  back: vi.fn(), success: vi.fn(), dismiss: vi.fn(), prevented: vi.fn(),
  listeners: new Set<(event: any) => void>(),
}))
vi.mock("react-native", () => ({
  View: ({ children }: any) => createElement("div", {}, children),
  TouchableOpacity: ({ children, disabled, onPress }: any) => createElement("button", { disabled, onClick: onPress }, children),
  Image: () => null,
  Text: ({ children }: any) => createElement("span", {}, children),
  TextInput: "input",
  BackHandler: { addEventListener: () => ({ remove: () => undefined }) },
  Keyboard: { dismiss: mocks.dismiss },
  useWindowDimensions: () => ({ width: 390 }),
}))
vi.mock("react-native-keyboard-controller", () => ({
  KeyboardAwareScrollView: ({ children }: any) => createElement("div", {}, children),
}))
vi.mock("expo-router", () => {
  const navigation = {
    addListener: (_name: string, listener: (event: any) => void) => {
      mocks.listeners.add(listener)
      return () => { mocks.listeners.delete(listener) }
    },
    dispatch: vi.fn(),
  }
  return { router: { back: mocks.back }, useNavigation: () => navigation, useIsFocused: () => true }
})
vi.mock("@wrack/react-native-tour-guide", () => ({ useTourGuide: () => ({ startTour: vi.fn() }) }))
vi.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({}) }))
vi.mock("@/shared/utils/tour-config", () => ({ tourYaCompletado: async () => true }))
vi.mock("@/features/division-campeon/hooks/useDivisionCampeon", () => ({ useCampeonatosJugador: () => ({}) }))
vi.mock("@/features/player/components/PlayerAchievementsCard", () => ({ default: () => null }))
vi.mock("@/shared/components/EmptyState", () => ({ default: () => null }))
vi.mock("@/shared/components/PullToRefresh", () => ({ default: ({ children }: any) => children }))
vi.mock("@/shared/components/QrCard", () => ({ default: () => "Código de jugador" }))
vi.mock("@/shared/hooks/useNavGuard", () => ({ useNavGuard: () => (fn: () => void) => fn() }))
vi.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
  launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: "file:///photo.jpg" }] }),
}))
vi.mock("@expo/vector-icons", () => ({ MaterialIcons: () => null }))
vi.mock("@/constants/theme", () => ({
  usePalette: () => ({}), Fonts: {}, Pad: { base: 16, xl: 24 }, Gap: {}, Radius: {}, MaxContentWidth: 640,
}))
vi.mock("@/infrastructure/auth/client", () => ({
  authClient: { useSession: () => ({ data: { user: { id: "owner" } }, isPending: false }) },
}))
vi.mock("@/features/jugador/api/jugadores", () => ({
  jugadorApi: { createMe: mocks.createMe, updateMe: mocks.updateMe, getMe: mocks.getMe, create: mocks.createPlayer, update: mocks.updatePlayer },
}))
vi.mock("@/infrastructure/cloudinary/upload", () => ({ uploadToCloudinary: mocks.upload }))
vi.mock("@/infrastructure/api/client", () => ({ api: { post: mocks.abandon } }))
vi.mock("@/shared/components/Toast", () => ({ useToast: () => ({ success: mocks.success }) }))
vi.mock("@/shared/components/CustomHeader", () => ({ default: ({ title }: any) => createElement("h1", {}, title) }))
vi.mock("@/shared/components/LoadingScreen", () => ({ default: () => null }))
vi.mock("@/shared/components/ErrorState", () => ({ default: ({ message }: any) => createElement("p", {}, message) }))
vi.mock("@/shared/components/FormSection", () => ({ default: ({ children }: any) => createElement("section", {}, children) }))
vi.mock("@/shared/components/FormTextField", () => ({
  default: ({ label, value, onChangeText, editable, inputRef }: any) => createElement("input", {
    "aria-label": label, value, disabled: editable === false, ref: inputRef,
    onChange: (event: any) => onChangeText(event.target.value),
  }),
}))
vi.mock("@/shared/components/SelectField", () => ({
  SelectField: ({ label, current, options, onSelect, readOnly }: any) => createElement("select", {
    "aria-label": label, value: current, disabled: readOnly,
    onChange: (event: any) => onSelect(event.target.value),
  }, createElement("option", { value: "" }, "Seleccionar"), ...options.map((option: any) => createElement("option", { key: option.id, value: option.id }, option.nombre))),
}))
vi.mock("@/shared/components/FormImagePicker", () => ({
  default: ({ label, onPress, disabled }: any) => createElement("button", { onClick: onPress, disabled }, label),
}))
vi.mock("@/shared/components/FormSaveBar", () => ({
  default: ({ label, saving, disabled, onSave }: any) => createElement("button", { onClick: onSave, disabled: saving || disabled }, saving ? "Guardando…" : label),
}))
vi.mock("@/shared/components/ConfirmationModal", () => ({
  default: ({ visible, title }: any) => visible ? createElement("div", { role: "dialog" }, title) : null,
}))

const created: Jugador = {
  id: "player", nombre: "Jugador de prueba", posicion: "MEDIO", foto: "https://example.com/photo.jpg",
  edad: null, telefono: null, showPhoneInPublicProfile: false,
  createdAt: "2026-12-12T00:00:00Z", updatedAt: "2026-12-12T00:00:00Z", telefonoRegistrado: true,
}

describe("profile form lifecycle", () => {
  let client: QueryClient
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.listeners.clear()
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(["jugadores", "me"], null)
    mocks.upload.mockResolvedValue({ mediaAssetId: "photo-asset" })
    mocks.back.mockImplementation(() => {
      for (const listener of mocks.listeners) listener({ preventDefault: mocks.prevented, data: { action: { type: "GO_BACK" } } })
    })
  })
  afterEach(() => { cleanup(); client.clear() })

  it("pide el teléfono al abrir un perfil anterior y conserva el código después de guardar", async () => {
    client.clear()
    const profile = { ...created, codigoPublico: "code" }
    mocks.getMe.mockResolvedValue({ ...profile, telefonoRegistrado: false })
    mocks.updateMe.mockResolvedValue(profile)
    render(<QueryClientProvider client={client}><MyProfileScreen /></QueryClientProvider>)
    const field = await screen.findByLabelText("Teléfono *")
    expect(screen.queryByText("Código de jugador")).toBeNull()
    fireEvent.change(field, { target: { value: "123" } })
    fireEvent.click(screen.getByText("Guardar y continuar"))
    expect(mocks.updateMe).not.toHaveBeenCalled()
    fireEvent.change(field, { target: { value: "5512345678" } })
    fireEvent.click(screen.getByText("Guardar y continuar"))
    await screen.findByText("Código de jugador")
    expect(mocks.updateMe).toHaveBeenCalledOnce()
    expect(mocks.createMe).not.toHaveBeenCalled()
    expect(screen.queryByLabelText("Teléfono *")).toBeNull()
  })

  it("abre un perfil con teléfono y ofrece completar la foto si falta", async () => {
    client.clear()
    mocks.getMe.mockResolvedValue({ ...created, foto: null })
    render(<QueryClientProvider client={client}><MyProfileScreen /></QueryClientProvider>)
    await screen.findByText("Completar foto")
    expect(screen.queryByText("Actualiza tu perfil")).toBeNull()
  })

  it("filtra por gestor, evita duplicados y guarda solo teléfonos pendientes", async () => {
    const player = { ...created, equipoGestorId: "team", telefonoRegistrado: false }
    const second = { ...player, id: "second", nombre: "Segundo" }
    const players = pendingTeamPhones([player, second, { ...player, equipoGestorId: null },
      { ...player, equipoGestorId: "other" }, { ...player, telefonoRegistrado: true }], "team")
    expect(players).toEqual([player, second])
    const refresh = vi.fn()
    mocks.updatePlayer.mockResolvedValueOnce({ ...player, telefonoRegistrado: true }).mockRejectedValueOnce({ response: { status: 409 } })
    render(<QueryClientProvider client={client}><PendingPhones teamId="team" players={players} refresh={refresh} onEdit={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByText("Completar teléfonos"))
    const first = screen.getByLabelText(player.nombre) as HTMLInputElement
    const other = screen.getByLabelText(second.nombre) as HTMLInputElement
    fireEvent.change(first, { target: { value: "5512345678" } })
    fireEvent.change(other, { target: { value: "+52 5512345678" } })
    fireEvent.click(screen.getByText("Guardar teléfonos"))
    expect(mocks.updatePlayer).not.toHaveBeenCalled()
    fireEvent.change(other, { target: { value: "5512345679" } })
    fireEvent.click(screen.getByText("Guardar teléfonos"))
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
    expect(mocks.updatePlayer.mock.calls.map(([id]) => id)).toEqual([player.id, second.id])
    expect(first.value).toBe("")
    expect(other.value).toBe("5512345679")
    expect(mocks.updatePlayer.mock.calls[0][1]).toEqual({ equipoId: "team" })
  })

  it("keeps the same native form and navigation guard when the created profile reaches the cache", async () => {
    let finish!: (player: Jugador) => void
    mocks.createMe.mockImplementation(() => new Promise<Jugador>((resolve) => { finish = resolve }))
    const view = render(<QueryClientProvider client={client}><MyProfileFormScreen /></QueryClientProvider>)
    const nameInput = screen.getByLabelText("Nombre completo *")
    fireEvent.change(nameInput, { target: { value: "Jugador de prueba" } })
    fireEvent.change(screen.getByLabelText("Posición *"), { target: { value: "MEDIO" } })
    fireEvent.change(screen.getByLabelText("Teléfono *"), { target: { value: "5512345678" } })
    fireEvent.click(screen.getByRole("button", { name: "Agregar foto de perfil" }))
    await screen.findByRole("button", { name: "Cambiar foto" })
    fireEvent.click(screen.getByRole("button", { name: "Crear perfil" }))
    await waitFor(() => expect(mocks.createMe).toHaveBeenCalledOnce())
    expect(mocks.dismiss).toHaveBeenCalledOnce()

    // Simulate the server/cache result arriving before mutateAsync finishes.
    await act(async () => { client.setQueryData(["jugadores", "me"], created) })
    view.rerender(<QueryClientProvider client={client}><MyProfileFormScreen /></QueryClientProvider>)
    expect(screen.getByLabelText("Nombre completo *")).toBe(nameInput)
    expect(screen.getByRole("heading", { name: "Crear perfil" })).toBeTruthy()
    expect((screen.getByRole("button", { name: "Guardando…" }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByLabelText("Teléfono *")).toBeTruthy()

    await act(async () => { finish(created) })
    await waitFor(() => expect(mocks.back).toHaveBeenCalledOnce())
    expect(mocks.prevented).not.toHaveBeenCalled()
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(mocks.success).toHaveBeenCalledWith("Perfil creado")
    expect(mocks.updateMe).not.toHaveBeenCalled()
    expect(mocks.abandon).not.toHaveBeenCalled()
  })

  it("preserves a team-player draft on failure, retries, and updates the roster without creating an account profile", async () => {
    const teamPlayer = { ...created, equipoGestorId: "team-1", equipos: [{ equipoId: "team-1", jugadorId: created.id, dorsal: 0, createdAt: created.createdAt }] }
    mocks.abandon.mockResolvedValue({})
    mocks.createPlayer.mockRejectedValueOnce(Object.assign(new Error("El teléfono ya está registrado"), { response: { status: 409 } })).mockResolvedValueOnce(teamPlayer)
    render(<QueryClientProvider client={client}><PlayerProfileForm initialJugador={null} equipoId="team-1" /></QueryClientProvider>)
    fireEvent.change(screen.getByLabelText("Nombre completo *"), { target: { value: created.nombre } })
    fireEvent.change(screen.getByLabelText("Posición *"), { target: { value: "MEDIO" } })
    fireEvent.change(screen.getByLabelText("Teléfono *"), { target: { value: "5512345678" } })
    fireEvent.change(screen.getByLabelText("Dorsal en este equipo *"), { target: { value: "0" } })
    fireEvent.click(screen.getByRole("button", { name: "Agregar foto de perfil" }))
    await screen.findByRole("button", { name: "Cambiar foto" })
    fireEvent.click(screen.getByRole("button", { name: "Registrar jugador" }))
    await waitFor(() => expect(mocks.abandon).toHaveBeenCalledWith("/api/media/photo-asset/abandon"))
    await waitFor(() => expect((screen.getByRole("button", { name: "Registrar jugador" }) as HTMLButtonElement).disabled).toBe(false))
    expect((screen.getByLabelText("Nombre completo *") as HTMLInputElement).value).toBe(created.nombre)
    expect((screen.getByLabelText("Teléfono *") as HTMLInputElement).value).toBe("5512345678")
    expect(mocks.back).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Registrar jugador" }))
    await waitFor(() => expect(mocks.back).toHaveBeenCalledOnce())
    expect(mocks.createPlayer).toHaveBeenCalledTimes(2)
    expect(mocks.createPlayer.mock.calls[1][0]).toMatchObject({ nombre: created.nombre, equipoId: "team-1", dorsal: 0, photoAssetId: "photo-asset" })
    expect(mocks.createPlayer.mock.calls[1][0]).not.toHaveProperty("telefono")
    expect(client.getQueryData(["jugadores", "equipo", "team-1"])).toEqual([teamPlayer])
    expect(mocks.createMe).not.toHaveBeenCalled()
    expect(mocks.prevented).not.toHaveBeenCalled()
  })

  it("edits a managed profile through the team API without recapturing the phone number", async () => {
    const teamPlayer = { ...created, equipoGestorId: "team-1", equipos: [{ equipoId: "team-1", jugadorId: created.id, dorsal: 10, createdAt: created.createdAt }] }
    mocks.updatePlayer.mockResolvedValue({ ...teamPlayer, nombre: "Nombre corregido" })
    render(<QueryClientProvider client={client}><PlayerProfileForm initialJugador={teamPlayer} equipoId="team-1" /></QueryClientProvider>)
    expect(screen.queryByLabelText("Teléfono *")).toBeNull()
    fireEvent.change(screen.getByLabelText("Nombre completo *"), { target: { value: "Nombre corregido" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
    await waitFor(() => expect(mocks.back).toHaveBeenCalledOnce())
    expect(mocks.updatePlayer).toHaveBeenCalledWith(created.id, expect.objectContaining({ equipoId: "team-1", nombre: "Nombre corregido", dorsal: 10 }))
    expect(mocks.updatePlayer.mock.calls[0][1]).not.toHaveProperty("telefono")
    expect(mocks.updateMe).not.toHaveBeenCalled()
    expect(mocks.upload).not.toHaveBeenCalled()
  })
})
