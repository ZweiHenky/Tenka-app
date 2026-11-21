import { useRef, useState } from "react"
import { ActivityIndicator, Platform, Share, TouchableOpacity, View, Text } from "react-native"
import QRCode from "react-native-qrcode-svg"
import type Svg from "react-native-svg"
import { Radius, Pad, Gap, usePalette, Fonts } from "@/constants/theme"
import { useToast } from "@/shared/components/Toast"
import { shareQrImage } from "@/shared/utils/share-qr-image"

interface Props {
  value: string
  label?: string
  hint?: string
  shareTitle?: string
}

export default function QrCard({ value, label, hint, shareTitle }: Props) {
  const Palette = usePalette()
  const toast = useToast()
  const svgRef = useRef<Svg | null>(null)
  const sharingRef = useRef(false)
  const [sharing, setSharing] = useState<"image" | "link" | null>(null)

  const handleShare = async (kind: "image" | "link") => {
    if (sharingRef.current) return
    sharingRef.current = true
    setSharing(kind)
    try {
      if (kind === "image") {
        const svg = svgRef.current
        if (!svg) throw new Error("QR no disponible")
        const base64 = await new Promise<string>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("No se pudo exportar el QR")), 10000)
          try {
            svg.toDataURL((data) => { clearTimeout(timer); resolve(data) }, { width: 1024, height: 1024 })
          } catch (error) {
            clearTimeout(timer)
            reject(error)
          }
        })
        await shareQrImage(base64, shareTitle ?? "Código QR")
      } else {
        await Share.share({ message: `${shareTitle ?? label ?? "Código QR"}\n\n${value}`, title: shareTitle ?? label })
      }
    } catch {
      toast.error(kind === "image" ? "No se pudo compartir el QR. Intenta compartir el enlace." : "No se pudo compartir el enlace.")
    } finally {
      sharingRef.current = false
      setSharing(null)
    }
  }

  return (
    <View style={{ alignItems: "center", backgroundColor: Palette.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.border, padding: Pad.xl, gap: Gap.md }}>
      <Text style={{ fontSize: 16, fontFamily: Fonts.bold, color: Palette.text }}>{label ?? "Código QR"}</Text>
      <View style={{ backgroundColor: Palette.white, borderRadius: Radius.md, padding: Pad.md }}>
        <QRCode value={value} size={200} quietZone={16} backgroundColor="#FFFFFF" color="#090B10" getRef={(svg) => { svgRef.current = svg }} />
      </View>
      <Text style={{ fontSize: 13, fontFamily: Fonts.sans, color: Palette.textMuted, textAlign: "center" }}>{hint ?? ""}</Text>
      {shareTitle ? (
        <View style={{ width: "100%", gap: Gap.sm }}>
          {Platform.OS !== "web" ? (
            <TouchableOpacity accessibilityRole="button" disabled={sharing !== null} onPress={() => { void handleShare("image") }}
              style={{ minHeight: 48, borderRadius: Radius.md, backgroundColor: Palette.cyan, alignItems: "center", justifyContent: "center", opacity: sharing ? 0.5 : 1 }}>
              {sharing === "image" ? <ActivityIndicator color={Palette.onAccent} /> : <Text style={{ fontFamily: Fonts.semiBold, color: Palette.onAccent }}>Compartir QR</Text>}
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity accessibilityRole="button" disabled={sharing !== null} onPress={() => { void handleShare("link") }}
            style={{ minHeight: 48, borderRadius: Radius.md, borderWidth: 1, borderColor: Palette.cyan, alignItems: "center", justifyContent: "center", opacity: sharing ? 0.5 : 1 }}>
            {sharing === "link" ? <ActivityIndicator color={Palette.cyan} /> : <Text style={{ fontFamily: Fonts.semiBold, color: Palette.cyan }}>Compartir enlace</Text>}
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  )
}
