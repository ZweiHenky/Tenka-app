// @vitest-environment jsdom
import { renderHook, cleanup } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { TextInput, View } from "react-native"
import type { KeyboardAwareScrollViewRef } from "react-native-keyboard-controller"
import { useFormErrorNavigation } from "../useFormErrorNavigation"

vi.mock("@/constants/theme", () => ({ Pad: { base: 16 } }))

describe("useFormErrorNavigation", () => {
  let frames: Map<number, FrameRequestCallback>
  let sequence: number

  beforeEach(() => {
    frames = new Map()
    sequence = 0
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      const id = ++sequence
      frames.set(id, callback)
      return id
    })
    vi.stubGlobal("cancelAnimationFrame", (id: number) => { frames.delete(id) })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  function flushFrame() {
    const scheduled = [...frames.values()]
    frames.clear()
    scheduled.forEach((callback) => callback(0))
  }

  function setup() {
    const hook = renderHook(() => useFormErrorNavigation())
    const content = {} as View
    const scrollTo = vi.fn()
    hook.result.current.attachContent(content)
    hook.result.current.attachScroll({ scrollTo } as unknown as KeyboardAwareScrollViewRef)
    const measureLayout = vi.fn((_relative: View, success: (x: number, y: number, width: number, height: number) => void) => success(0, 320, 100, 48))
    const node = { measureLayout } as unknown as View
    return { ...hook, content, scrollTo, measureLayout, node }
  }

  it("mide desde el contenido y enfoca el texto después del evento de validación", () => {
    const { result, content, node, scrollTo, measureLayout } = setup()
    const focus = vi.fn()
    result.current.field("nombre").ref(node)
    result.current.bindInput("nombre")({ focus } as unknown as TextInput)
    expect(measureLayout).not.toHaveBeenCalled()
    result.current.goToError("nombre")
    flushFrame()
    expect(measureLayout.mock.calls[0][0]).toBe(content)
    expect(focus).toHaveBeenCalledOnce()
    expect(scrollTo).toHaveBeenCalledWith({ y: 304, animated: false })
  })

  it("espera al montaje y layout de una sección avanzada que estaba cerrada", () => {
    const { result, node, scrollTo } = setup()
    result.current.goToError("instagram")
    flushFrame()
    expect(scrollTo).not.toHaveBeenCalled()
    const props = result.current.field("instagram")
    props.ref(node)
    props.onLayout()
    flushFrame()
    expect(scrollTo).toHaveBeenCalledOnce()
    props.onLayout()
    flushFrame()
    expect(scrollTo).toHaveBeenCalledOnce()
  })

  it("cancela solicitudes pendientes al desmontar el formulario", () => {
    const { result, node, unmount, scrollTo } = setup()
    result.current.field("categoriaId").ref(node)
    result.current.goToError("categoriaId")
    unmount()
    flushFrame()
    expect(scrollTo).not.toHaveBeenCalled()
    expect(frames.size).toBe(0)
  })
})
