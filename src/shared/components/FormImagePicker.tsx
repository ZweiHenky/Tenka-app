import { ActivityIndicator, Image, Text, TouchableOpacity, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Gap, Pad, Radius, usePalette } from "@/constants/theme"
import { FormTokens, FormType } from "@/constants/forms"
import FormFieldError from "./FormFieldError"

interface Props {
  uri?: string | null
  label: string
  hint?: string
  error?: string
  onPress: () => void
  disabled?: boolean
  busy?: boolean
  variant?: "avatar" | "cover"
  icon?: keyof typeof MaterialIcons.glyphMap
}

export default function FormImagePicker({ uri, label, hint, error, onPress, disabled, busy = false, variant = "avatar", icon = "add-photo-alternate" }: Props) {
  const palette = usePalette()
  const blocked = !!disabled || busy
  const avatar = variant === "avatar"
  return <View collapsable={false} style={{ gap: Gap.sm, alignItems: avatar ? "center" : "stretch" }}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: blocked, busy }} disabled={blocked} onPress={onPress} activeOpacity={0.75}>
      <View collapsable={false}
      style={{ gap: Gap.md, alignItems: avatar ? "center" : "stretch" }}>
      {avatar ? <View style={{ padding: Pad.micro, borderWidth: 1, borderColor: error ? palette.danger : palette.cyan20, borderRadius: Radius.full }}>
        <View style={{ width: FormTokens.avatarSize, height: FormTokens.avatarSize, borderRadius: Radius.full, overflow: "hidden", backgroundColor: palette.cyan10, alignItems: "center", justifyContent: "center" }}>
          {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" accessibilityLabel="Vista previa de la imagen" /> : <MaterialIcons name={icon} size={48} color={palette.cyan} accessible={false} />}
        </View>
        <View style={{ position: "absolute", bottom: 0, right: 0, width: 36, height: 36, borderRadius: Radius.full, borderWidth: 3, borderColor: palette.black, backgroundColor: disabled ? palette.surfaceLight : palette.cyan, justifyContent: "center", alignItems: "center" }}>
          {busy ? <ActivityIndicator size="small" color={disabled ? palette.textSecondary : palette.onAccent} /> : <MaterialIcons name="photo-camera" size={18} color={disabled ? palette.textSecondary : palette.onAccent} accessible={false} />}
        </View>
      </View> : <View style={{ aspectRatio: 16 / 9, borderRadius: Radius.xl, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: error ? palette.danger : palette.border, backgroundColor: palette.surfaceLight, justifyContent: "center", alignItems: "center" }}>
        {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" accessibilityLabel="Vista previa de portada" /> : <MaterialIcons name={icon} size={40} color={palette.cyan} accessible={false} />}
        {busy ? <ActivityIndicator style={{ position: "absolute" }} color={palette.cyan} /> : null}
      </View>}
      <Text style={{ ...FormType.input, color: disabled ? palette.textSecondary : palette.cyan, textAlign: "center", paddingVertical: Pad.micro }}>{label}</Text>
      </View>
    </TouchableOpacity>
    {hint ? <Text style={{ ...FormType.body, color: palette.textSecondary, textAlign: avatar ? "center" : "left" }}>{hint}</Text> : null}
    <FormFieldError message={error} />
  </View>
}
