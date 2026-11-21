import { File, Paths } from "expo-file-system"
import * as Sharing from "expo-sharing"

export async function shareQrImage(base64: string, title: string): Promise<void> {
  if (!await Sharing.isAvailableAsync()) throw new Error("Compartir no está disponible")
  if (!base64) throw new Error("La imagen QR está vacía")
  // Keep the cache file after the chooser closes: Android targets may read it later.
  const file = new File(Paths.cache, `tenka-liga-qr-${Date.now()}-${Math.random().toString(36).slice(2)}.png`)
  file.write(base64, { encoding: "base64" })
  await Sharing.shareAsync(file.uri, {
    mimeType: "image/png",
    UTI: "public.png",
    dialogTitle: title,
  })
}
