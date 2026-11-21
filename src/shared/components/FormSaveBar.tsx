import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native"
import { KeyboardStickyView } from "react-native-keyboard-controller"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Fonts, Pad, Radius, usePalette } from "@/constants/theme"

interface Props {
  label: string
  saving: boolean
  onSave: () => void
  onHeightChange: (height: number) => void
  disabled?: boolean
  busyLabel?: string
}

export default function FormSaveBar({ label, saving, onSave, onHeightChange, disabled = false, busyLabel = "Guardando…" }: Props) {
  const Palette = usePalette()
  const insets = useSafeAreaInsets()
  return (
    <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }} style={{ position: "absolute", bottom: 0, left: 0, right: 0 }}>
      <View onLayout={(event) => onHeightChange(event.nativeEvent.layout.height)} style={{ backgroundColor: Palette.surface, borderTopWidth: 1, borderColor: Palette.border, paddingTop: Pad.md, paddingHorizontal: Pad.base, paddingBottom: Math.max(insets.bottom, Pad.md) }}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ disabled: saving || disabled, busy: saving }}
          accessibilityLabel={saving ? busyLabel : label}
          disabled={saving || disabled}
          onPress={onSave}
          style={{ minHeight: 48, justifyContent: "center", alignItems: "center", flexDirection: "row", gap: Pad.sm, padding: Pad.md, borderRadius: Radius.lg, backgroundColor: disabled ? Palette.surfaceLight : Palette.cyan }}
        >
          {saving ? <ActivityIndicator color={Palette.onAccent} /> : null}
          <Text accessibilityLiveRegion="polite" style={{ flexShrink: 1, textAlign: "center", fontFamily: Fonts.semiBold, fontSize: 16, color: disabled ? Palette.textSecondary : Palette.onAccent }}>{saving ? busyLabel : label}</Text>
        </TouchableOpacity>
      </View>
    </KeyboardStickyView>
  )
}
