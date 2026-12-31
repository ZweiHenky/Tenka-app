// @vitest-environment jsdom
import { createElement } from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AdFreeState } from "../ad-free"
import AdFreeSubscriptionCard from "./AdFreeSubscriptionCard"

const mocks = vi.hoisted(() => ({
  platform: { OS: "android" },
  success: vi.fn(),
  subscription: {} as any,
  prices: {} as any,
  purchase: vi.fn(), restore: vi.fn(), sync: vi.fn(), refetch: vi.fn(), priceRefetch: vi.fn(), share: vi.fn(), info: vi.fn(), error: vi.fn(), openURL: vi.fn(),
}))
vi.mock("react-native", () => ({
  View: ({ children }: any) => createElement("div", {}, children),
  Text: ({ children }: any) => createElement("span", {}, children),
  ActivityIndicator: () => createElement("span", { role: "progressbar" }),
  Pressable: ({ children, onPress, disabled, accessibilityState }: any) => createElement("button", {
    onClick: onPress, disabled, "aria-expanded": accessibilityState?.expanded,
  }, children),
  Platform: mocks.platform, Linking: { openURL: mocks.openURL }, Share: { share: mocks.share },
}))
vi.mock("expo-constants", () => ({ default: { expoConfig: { version: "1.0.4" } } }))
vi.mock("@/infrastructure/config/env", () => ({ env: { APP_ENV: "preview" } }))
vi.mock("@/constants/theme", () => ({ Fonts: {}, Gap: {}, Pad: {}, Radius: {}, usePalette: () => ({}) }))
vi.mock("@tanstack/react-query", () => ({ useQuery: () => mocks.prices }))
vi.mock("../SubscriptionProvider", () => ({ useSubscription: () => mocks.subscription }))
vi.mock("@/infrastructure/billing/revenueCatNative", () => ({ revenueCatClient: {} }))
vi.mock("@/infrastructure/api/client", () => ({ api: {} }))
vi.mock("@/shared/components/Toast", () => ({ useToast: () => ({ info: mocks.info, error: mocks.error, success: mocks.success }) }))
vi.mock("./LeaguePlanSelection", () => ({ default: () => null }))

const freeState: AdFreeState = {
  enabled: true, billingAccountId: "account", store: null, willRenew: null, verificationBlocked: false, purchasesEnabled: true,
  catalog: { version: "1", planCode: "PLAN_1", entitlement: "plan1", billingInterval: "MONTHLY", products: { GOOGLE: {} as any, APPLE: {} as any } },
  management: { code: "FREE", selectedLeagueId: "l1", freeDivisionIds: [], selectionVersion: 1, selectionRequired: false, paidUntil: null, leagues: [] },
}
const setup = () => render(<AdFreeSubscriptionCard userId="owner" organizer />)

describe("subscription screen actions", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.platform.OS = "android"
    mocks.openURL.mockResolvedValue(undefined)
    mocks.subscription = { data: freeState, busy: false, isPending: false, isError: false, purchase: mocks.purchase, restore: mocks.restore, sync: mocks.sync, refetch: mocks.refetch }
    mocks.prices = { data: { price: "$499.00", currency: "MXN" }, isLoading: false, isError: false, refetch: mocks.priceRefetch }
  })

  it("shows Apple renewal terms, localized pricing, legal links and direct restore", async () => {
    mocks.platform.OS = "ios"
    setup()
    expect(screen.getByText(/se renueva automáticamente cada mes/)).toBeTruthy()
    expect(screen.getByText("$499.00", { exact: false })).toBeTruthy()
    fireEvent.click(screen.getByText("Términos de uso (EULA)"))
    fireEvent.click(screen.getByText("Política de privacidad"))
    expect(mocks.openURL).toHaveBeenCalledWith("https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")
    expect(mocks.openURL).toHaveBeenCalledWith("https://tenka.studio/aviso-de-privacidad")
    fireEvent.click(screen.getByText("Restaurar compras"))
    await waitFor(() => expect(mocks.restore).toHaveBeenCalledOnce())
  })

  it("keeps Apple checkout available with a valid offer", async () => {
    mocks.platform.OS = "ios"
    setup()
    fireEvent.click(screen.getByText("Suscribirme a Plan 1"))
    await waitFor(() => expect(mocks.purchase).toHaveBeenCalledOnce())
  })

  it("keeps iOS price errors recoverable without exposing diagnostics", () => {
    mocks.platform.OS = "ios"
    mocks.prices.isError = true
    setup()
    expect(screen.queryByText(/diagnóstico/i)).toBeNull()
    expect(screen.getByText("Reintentar precio")).toBeTruthy()
    fireEvent.click(screen.getByText("Suscribirme a Plan 1"))
    expect(mocks.purchase).not.toHaveBeenCalled()
  })

  it("waits for verified state before presenting a current plan or a purchase action", () => {
    mocks.subscription = { ...mocks.subscription, data: undefined, isPending: true }
    setup()
    expect(screen.getByText("Consultando tu suscripción…")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Suscribirme a Plan 1" })).toBeNull()
    expect(screen.queryByText("Gratis")).toBeTruthy() // The comparison still describes the free offer.
    expect(screen.queryByText("1 liga · Hasta 3 divisiones · Con anuncios")).toBeNull()
  })

  it("recovers a failed initial load through retry", async () => {
    mocks.subscription = { ...mocks.subscription, data: undefined, isError: true }
    setup()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    await waitFor(() => expect(mocks.refetch).toHaveBeenCalledOnce())
    expect(mocks.purchase).not.toHaveBeenCalled()
  })

  it("shows normal cancellation feedback and restores the purchase button", async () => {
    mocks.purchase.mockResolvedValue({ outcome: "CANCELED" })
    setup()
    fireEvent.click(screen.getByRole("button", { name: "Suscribirme a Plan 1" }))
    await waitFor(() => expect(mocks.info).toHaveBeenCalledWith("Compra cancelada."))
    expect(mocks.error).not.toHaveBeenCalled()
    expect((screen.getByRole("button", { name: "Suscribirme a Plan 1" }) as HTMLButtonElement).disabled).toBe(false)
  })

  it("retries pricing without exposing diagnostics or opening a purchase", async () => {
    mocks.prices = { ...mocks.prices, data: undefined, isError: true }
    setup()
    expect(screen.queryByText(/diagnóstico/i)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar precio" }))
    await waitFor(() => expect(mocks.priceRefetch).toHaveBeenCalledOnce())
    expect(mocks.purchase).not.toHaveBeenCalled()
  })

  it("waits for server activation, with no manual verification or repeat purchase", () => {
    mocks.subscription.data = { ...freeState, activeAttempt: { id: "pending", kind: "PURCHASE", store: "GOOGLE", status: "PENDING" } }
    const view = setup()
    expect(screen.getByText(/Actualizaremos tu plan automáticamente/)).toBeTruthy()
    expect(screen.queryByText("Suscribirme a Plan 1")).toBeNull()
    expect(screen.queryByText("Restaurar compras")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /Ayuda y compras/ }))
    expect(screen.queryByText(/Verificar compra/i)).toBeNull()
    expect(mocks.success).not.toHaveBeenCalled()
    mocks.subscription.data = { ...freeState, management: { ...freeState.management, code: "PLAN_1", paidUntil: new Date(Date.now() + 60_000).toISOString() } }
    view.rerender(<AdFreeSubscriptionCard userId="owner" organizer />)
    expect(mocks.success).toHaveBeenCalledWith("¡Plan 1 activado!")
    expect(screen.getByText("Activo")).toBeTruthy()
    expect(mocks.purchase).not.toHaveBeenCalled()
  })

  it("shows store management instead of repurchase for an active non-renewing plan", async () => {
    mocks.subscription.data = { ...freeState, store: "GOOGLE", willRenew: false, management: { ...freeState.management, code: "PLAN_1", paidUntil: new Date(Date.now() + 86_400_000).toISOString() } }
    setup()
    expect(screen.queryByRole("button", { name: "Suscribirme a Plan 1" })).toBeNull()
    expect(screen.getByText(/Renovación desactivada/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Administrar suscripción" }))
    await waitFor(() => expect(mocks.openURL).toHaveBeenCalledWith("https://play.google.com/store/account/subscriptions"))
    expect(mocks.info).not.toHaveBeenCalled()
  })

  it("offers support for a blocked Apple verification without another purchase", () => {
    mocks.subscription.data = {
      ...freeState, verificationBlocked: true, verificationBlockedReason: "UNKNOWN_PRODUCT",
      activeAttempt: { id: "pending", kind: "PURCHASE", store: "APPLE", status: "VERIFYING" },
    }
    setup()
    expect(screen.getByText(/No pudimos confirmar el producto comprado/)).toBeTruthy()
    expect(screen.getByText("Contactar a soporte")).toBeTruthy()
    expect(screen.queryByText("Verificar compra")).toBeNull()
    expect(mocks.purchase).not.toHaveBeenCalled()
  })

  it("explains paused sales and keeps restore directly available", async () => {
    mocks.subscription.data = { ...freeState, purchasesEnabled: false }
    setup()
    expect(screen.getByText("Próximamente disponible")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Suscribirme a Plan 1" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Restaurar compras" }))
    await waitFor(() => expect(mocks.restore).toHaveBeenCalledOnce())
  })
})
