import { Text } from "react-native"
import { Fonts, Pad, usePalette } from "@/constants/theme"

export default function FormFieldError({ message }: { message?: string | null }) {
  const Palette = usePalette()
  return message ? (
    <Text selectable accessibilityLiveRegion="polite" style={{ color: Palette.danger, fontFamily: Fonts.sans, fontSize: 12, marginTop: Pad.micro }}>{message}</Text>
  ) : null
}
