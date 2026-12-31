// @vitest-environment jsdom
import { createElement, useEffect, type ReactNode } from "react"
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { usePublicLeague } from "./usePublicLeague"
import { divisionLabel } from "@/features/division/utils/division-label"

const mocks = vi.hoisted(() => ({ getById: vi.fn(), focused: true }))
vi.mock("@/features/league/api/leagues", () => ({ leagueApi: { getById: mocks.getById } }))
vi.mock("expo-router", () => ({
  useFocusEffect: function useFocusEffect(effect: () => void | (() => void)) {
    const focused = mocks.focused
    useEffect(() => { if (focused) return effect() }, [effect, focused])
  },
}))

const emptyLeague = { id: "prueba", nombre: "Prueba", divisiones: [] }
const publishedLeague = {
  ...emptyLeague,
  divisiones: [{ id: "premier", nombre: "Premier", categoria: { nombre: "INFANTIL" } }],
}

describe("public league focus refresh", () => {
  let client: QueryClient
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.focused = true
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    mocks.getById.mockResolvedValue(publishedLeague)
  })
  afterEach(() => { cleanup(); client.clear() })
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)

  it("recovers published divisions despite a fresh empty entry in the shared cache", async () => {
    client.setQueryData(["leagues", "prueba"], emptyLeague)
    const { result } = renderHook(() => ({ ...usePublicLeague("prueba") }), { wrapper })
    await waitFor(() => expect(result.current.data?.divisiones).toEqual(publishedLeague.divisiones))
    expect(mocks.getById).toHaveBeenCalledExactlyOnceWith("prueba")
    expect(divisionLabel(result.current.data!.divisiones![0])).toBe("Premier · INFANTIL")
  })

  it("revalidates when returning to the screen before the cache becomes stale", async () => {
    client.setQueryData(["leagues", "prueba"], publishedLeague)
    const { result, rerender } = renderHook(() => ({ ...usePublicLeague("prueba") }), { wrapper })
    await waitFor(() => expect(result.current.isFetching).toBe(false))
    expect(mocks.getById).toHaveBeenCalledOnce()
    mocks.focused = false
    rerender()
    mocks.getById.mockResolvedValue({ ...publishedLeague, divisiones: [{ id: "another", nombre: "Nueva división" }] })
    mocks.focused = true
    rerender()
    await waitFor(() => expect(result.current.data?.divisiones?.[0].id).toBe("another"))
    expect(mocks.getById).toHaveBeenCalledTimes(2)
  })

  it("shares an ongoing initial request rather than canceling it or fetching twice", async () => {
    let finish!: (value: typeof publishedLeague) => void
    mocks.getById.mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    const { result } = renderHook(() => ({ ...usePublicLeague("prueba") }), { wrapper })
    await waitFor(() => expect(mocks.getById).toHaveBeenCalledOnce())
    await act(async () => { finish(publishedLeague) })
    await waitFor(() => expect(result.current.data?.divisiones?.[0].id).toBe("premier"))
    expect(mocks.getById).toHaveBeenCalledOnce()
  })
})
