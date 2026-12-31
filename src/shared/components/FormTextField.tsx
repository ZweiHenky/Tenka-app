import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react"
import { Text, TextInput, View, type TextInputProps, type StyleProp, type ViewStyle } from "react-native"
import { BottomSheetTextInput } from "@gorhom/bottom-sheet"
import { MaterialIcons } from "@expo/vector-icons"
import { Gap, Pad, usePalette } from "@/constants/theme"
import { formControlStyle, FormTokens, FormType } from "@/constants/forms"
import FormFieldError from "./FormFieldError"

export interface FormTextFieldProps extends TextInputProps {
  label?: string
  icon?: keyof typeof MaterialIcons.glyphMap
  leading?: ReactNode
  error?: string | null
  hint?: string
  counter?: string
  inputRef?: Ref<TextInput>
  containerStyle?: StyleProp<ViewStyle>
  inSheet?: boolean
}

/** Single-line by default; only deliberate descriptions opt in to multiline. */
export default function FormTextField({ label, icon, leading, error, hint, counter, inputRef, containerStyle, inSheet = false, style, multiline = false, ...props }: FormTextFieldProps) {
  const palette = usePalette()
  const [focused, setFocused] = useState(false)
  const nativeInputRef = useRef<TextInput | null>(null)
  useImperativeHandle(inputRef, () => nativeInputRef.current!)
  const disabled = props.editable === false
  const Input = inSheet ? BottomSheetTextInput : TextInput
  return <View collapsable={false} style={[{ gap: Gap.sm }, containerStyle]}>
    {label || counter ? <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
      {label ? <Text style={{ ...FormType.label, flex: 1, color: palette.textSecondary }}>{label}</Text> : <View style={{ flex: 1 }} />}
      {counter ? <Text style={{ ...FormType.caption, color: palette.textMuted, fontVariant: ["tabular-nums"] }}>{counter}</Text> : null}
    </View> : null}
    {/* Preserve native parents when focus/editability changes during a save.
        Use text color instead of group opacity for the disabled state: opacity
        changes can change Fabric's flattened hierarchy around the icon/input. */}
    <View collapsable={false} style={{ ...formControlStyle(palette, { error: !!error, active: focused }), flexDirection: "row", alignItems: multiline ? "flex-start" : "center", gap: Gap.md }}>
      {leading ?? (icon ? <View style={multiline ? { paddingTop: Pad.base } : undefined}><MaterialIcons name={icon} size={20} color={error ? palette.danger : focused ? palette.cyan : palette.textMuted} accessible={false} /></View> : null)}
      <Input {...props} ref={(node) => { nativeInputRef.current = node ?? null }} multiline={multiline} numberOfLines={multiline ? props.numberOfLines : 1}
        accessibilityLabel={props.accessibilityLabel ?? label} placeholderTextColor={palette.textMuted} selectionColor={palette.cyan}
        onFocus={(event) => { setFocused(true); props.onFocus?.(event) }} onBlur={(event) => { setFocused(false); props.onBlur?.(event) }}
        style={[{ ...FormType.input, flex: 1, minWidth: 0, minHeight: multiline ? FormTokens.multilineHeight : FormTokens.inputHeight, paddingVertical: Pad.base, color: disabled ? palette.textSecondary : palette.text, textAlignVertical: multiline ? "top" : "center" }, style]} />
    </View>
    <FormFieldError message={error} />
    {hint ? <Text style={{ ...FormType.caption, color: palette.textMuted }}>{hint}</Text> : null}
  </View>
}
