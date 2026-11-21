// @vitest-environment jsdom
import type { ComponentProps, ReactNode } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import BillingPurchasePlan from "./BillingPurchasePlan"
import BillingPlanCard from "./BillingPlanCard"
import type { BillingState } from "../types"

// Exercise the presentation flow in the existing DOM test runner. Native layout
// and store I/O remain outside this test; callbacks are the commerce boundary.
vi.mock("react-native", async () => {
  const { createElement } = await import("react")
  interface NativeProps {
    children?: ReactNode
    onPress?: () => void
    disabled?: boolean
    accessibilityRole?: string
    accessibilityLabel?: string
    accessibilityState?: { checked?: boolean; expanded?: boolean }
  }
  const view = ({ children }: NativeProps) => createElement("div", null, children)
  const text = ({ children }: NativeProps) => createElement("span", null, children)
  const pressable = ({ children, onPress, disabled, accessibilityRole, accessibilityLabel, accessibilityState }: NativeProps) => createElement("button", {
    onClick: onPress, disabled, role: accessibilityRole, "aria-label": accessibilityLabel,
    "aria-checked": accessibilityState?.checked, "aria-expanded": accessibilityState?.expanded,
  }, children)
  return { View: view, Text: text, Pressable: pressable, ActivityIndicator: () => null, Platform: { select: () => 0 } }
})
vi.mock("@expo/vector-icons", () => ({ MaterialIcons: () => null }))
vi.mock("@/constants/theme", () => ({ Fonts: {}, Gap: {}, Pad: {}, usePalette: () => ({}), Radius: {} }))

afterEach(cleanup)

function purchaseProps(overrides: Partial<ComponentProps<typeof BillingPurchasePlan>> = {}): ComponentProps<typeof BillingPurchasePlan> {
  return {
    capacity: 3,
    period: { capacity: 3, billingInterval: "MONTHLY", offeringId: "capacity_3", packageId: "$rc_monthly", productIdentifier: "tenka_capacity_3:monthly", status: "AVAILABLE", priceString: "$389.00", currencyCode: "MXN" },
    onCapacityChange: vi.fn(), divisions: [{ id: "fixed", nombre: "Primera", ligaId: "league", ligaNombre: "Liga" }],
    divisionsLoading: false, divisionsError: false, onRetryDivisions: vi.fn(), selectedDivisionIds: [], fixedDivisionId: "fixed",
    onToggleDivision: vi.fn(), selectionFits: true, canPurchase: true, busy: false, onPurchase: vi.fn(), ...overrides,
  }
}

describe("billing purchase presentation", () => {
  it("requires reviewing divisions before requesting purchase and preserves the store price", () => {
    const props = purchaseProps()
    render(<BillingPurchasePlan {...props} />)
    expect(screen.getByText("$389.00", { exact: false })).toBeTruthy()
    expect(screen.queryByRole("checkbox")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }))
    expect(props.onPurchase).not.toHaveBeenCalled()
    const fixedDivision = screen.getByRole("checkbox") as HTMLButtonElement
    expect(fixedDivision.disabled).toBe(true)
    expect(fixedDivision.getAttribute("aria-checked")).toBe("true")
    fireEvent.click(screen.getByRole("button", { name: "Revisar y continuar" }))
    expect(props.onPurchase).toHaveBeenCalledExactlyOnceWith(props.period)
  })

  it("allows correcting an oversized selection before confirming", () => {
    const props = purchaseProps({ selectionFits: false, selectedDivisionIds: ["a", "b", "c"] })
    render(<BillingPurchasePlan {...props} />)
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }))
    expect((screen.getByRole("button", { name: "Revisar y continuar" }) as HTMLButtonElement).disabled).toBe(true)
    expect(props.onPurchase).not.toHaveBeenCalled()
  })

  it.each([{ divisionsLoading: true }, { divisionsError: true }])("blocks confirmation until division data is ready: %o", (overrides) => {
    const props = purchaseProps(overrides)
    render(<BillingPurchasePlan {...props} />)
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }))
    expect((screen.getByRole("button", { name: "Revisar y continuar" }) as HTMLButtonElement).disabled).toBe(true)
    expect(props.onPurchase).not.toHaveBeenCalled()
  })

  it("keeps read-only prices browsable without exposing purchase actions", () => {
    const props = purchaseProps({ canPurchase: false })
    render(<BillingPurchasePlan {...props} />)
    fireEvent.click(screen.getByRole("radio", { name: "10 divisiones" }))
    expect(props.onCapacityChange).toHaveBeenCalledWith(10)
    expect(screen.queryByRole("button", { name: "Continuar" })).toBeNull()
    expect(props.onPurchase).not.toHaveBeenCalled()
  })

  it("does not prepare a purchase for an unavailable store product", () => {
    const props = purchaseProps({ period: {
      capacity: 3, billingInterval: "MONTHLY", offeringId: "capacity_3", packageId: "$rc_monthly", productIdentifier: "tenka_capacity_3:monthly",
      status: "UNAVAILABLE", reason: "MISSING_PACKAGE", priceString: null, currencyCode: null,
    } })
    render(<BillingPurchasePlan {...props} />)
    const next = screen.getByRole("button", { name: "Continuar" }) as HTMLButtonElement
    expect(next.disabled).toBe(true)
    fireEvent.click(next)
    expect(props.onPurchase).not.toHaveBeenCalled()
    expect(screen.queryByRole("checkbox")).toBeNull()
  })
})

describe("current billing plan", () => {
  const state: BillingState = {
    role: "LIGA", effectiveAccess: "PAID", billingAccountId: "billing", revenueCatAppUserId: "billing",
    effectiveCapacity: 3, limits: { teams: 40, leagues: 3, divisions: 3 }, freeManagementGrant: null, purchasesEnabled: true,
    subscriptionManagement: { billingInterval: "MONTHLY", store: "GOOGLE", willRenew: false, url: "https://play.google.com/store/account/subscriptions" },
  }
  it("keeps paid access clear when renewal has been turned off", () => {
    const onChange = vi.fn()
    render(<BillingPlanCard state={state} testMode={false} canChange changeOpen={false} onChange={onChange} onManage={vi.fn()} />)
    expect(screen.getByText("Activo")).toBeTruthy()
    expect(screen.getByText("3 divisiones")).toBeTruthy()
    expect(screen.getByText(/Hasta 3 ligas/)).toBeTruthy()
    expect(screen.getByText(/Conservas tu plan hasta que termine el periodo pagado/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /Cambiar plan/ }))
    expect(onChange).toHaveBeenCalledOnce()
  })
})
