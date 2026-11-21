import { useCallback, useEffect, useRef } from "react"
import type { TextInput, View } from "react-native"
import type { KeyboardAwareScrollViewRef } from "react-native-keyboard-controller"
import { Pad } from "@/constants/theme"

/** Measures after disclosure content mounts, so hidden fields can be reached too. */
export function useFormErrorNavigation() {
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null)
  const contentRef = useRef<View>(null)
  const fields = useRef(new Map<string, View>())
  const inputs = useRef(new Map<string, TextInput>())
  const pending = useRef<string | null>(null)
  const frame = useRef<number | null>(null)

  const reveal = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      frame.current = null
      const key = pending.current
      const field = key ? fields.current.get(key) : null
      const content = contentRef.current
      if (!key || !field || !content) return
      field.measureLayout(content, (_x, y) => {
        if (pending.current !== key) return
        pending.current = null
        inputs.current.get(key)?.focus()
        scrollRef.current?.scrollTo({ y: Math.max(0, y - Pad.base), animated: false })
      }, () => { /* A newly mounted disclosure retries from onLayout. */ })
    })
  }, [])

  const goToError = useCallback((key: string) => {
    pending.current = key
    reveal()
  }, [reveal])

  const field = useCallback((key: string) => ({
    collapsable: false as const,
    ref: (node: View | null) => {
      if (node) fields.current.set(key, node)
      else fields.current.delete(key)
    },
    onLayout: () => { if (pending.current) reveal() },
  }), [reveal])

  const bindInput = useCallback((key: string) => (node: TextInput | null) => {
    if (node) inputs.current.set(key, node)
    else inputs.current.delete(key)
  }, [])

  const attachScroll = useCallback((node: KeyboardAwareScrollViewRef | null) => {
    scrollRef.current = node
  }, [])

  const attachContent = useCallback((node: View | null) => {
    contentRef.current = node
  }, [])

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
  }, [])

  return { attachScroll, attachContent, field, bindInput, goToError }
}

export type FormErrorNavigation = ReturnType<typeof useFormErrorNavigation>
