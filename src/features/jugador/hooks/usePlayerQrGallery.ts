import { useEffect, useRef, useState } from "react"
import * as ImagePicker from "expo-image-picker"
import { scanFromURLAsync } from "expo-camera"
import { parsePlayerCode } from "../utils/player-code"

export function usePlayerQrGallery({ onRead, onError }: {
  onRead: (code: string) => Promise<void>
  onError: (message: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const generation = useRef(0)
  useEffect(() => () => { generation.current += 1 }, [])

  const cancel = () => {
    generation.current += 1
    locked.current = false
    setBusy(false)
  }

  const open = async () => {
    if (locked.current) return
    locked.current = true
    const current = ++generation.current
    setBusy(true)
    onError("")
    try {
      // The system picker grants access to just the selected image.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"], allowsEditing: false, allowsMultipleSelection: false, quality: 1,
      })
      if (current !== generation.current || result.canceled) return
      const image = result.assets[0]
      if (!image) { onError("No se pudo abrir la imagen seleccionada."); return }
      const scanned = await scanFromURLAsync(image.uri, ["qr"])
      if (current !== generation.current) return
      const codes = [...new Set(scanned.map((code) => code.data.trim()))]
      if (codes.length === 0) { onError("No se encontró un QR legible. Elige una imagen donde el código se vea completo y de cerca."); return }
      if (codes.length > 1) { onError("La imagen contiene varios códigos QR. Elige una imagen con un solo código."); return }
      const code = parsePlayerCode(codes[0])
      if (!code) { onError("Este QR no contiene un código de jugador válido. Elige el QR del perfil del jugador."); return }
      await onRead(code)
    } catch {
      if (current === generation.current) onError("No se pudo abrir o leer la imagen. Intenta seleccionar otra.")
    } finally {
      if (current === generation.current) { locked.current = false; setBusy(false) }
    }
  }

  return { open, cancel, busy }
}
