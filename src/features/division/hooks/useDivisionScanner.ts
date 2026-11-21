import { useState, useRef, useEffect } from "react"
import { scanFromURLAsync } from "expo-camera"
import * as ImagePicker from "expo-image-picker"
import type { BarcodeScanningResult } from "expo-camera"
import { useAssignTeam, useReplaceTeam } from "@/features/division-equipo/hooks/useDivisionEquipo"
import { useToast } from "@/shared/components/Toast"
import { teamApi } from "@/features/team/api/teams"
import type { DivisionEquipoByDivision } from "@/features/division-equipo/api/division-equipo"
import type { EquipoResponse } from "@/features/team/api/teams"

interface PendingReplacement {
  source: EquipoResponse
  target: EquipoResponse
}

export function useDivisionScanner(
  divisionId: string,
  links: DivisionEquipoByDivision[],
) {
  const toast = useToast()
  const assignTeam = useAssignTeam()
  const replaceTeam = useReplaceTeam()
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scannerError, setScannerError] = useState("")
  const [replacementSource, setReplacementSource] = useState<EquipoResponse | null>(null)
  const [pendingReplacement, setPendingReplacement] = useState<PendingReplacement | null>(null)
  const scanningLocked = useRef(false)
  const session = useRef(0)
  const galleryLocked = useRef(false)

  useEffect(() => () => { session.current += 1 }, [])

  const handleAssign = (equipoId: string) => {
    assignTeam.mutate(
      { divisionId, equipoId },
      {
        onSuccess: () => toast.success("Equipo asignado"),
        onError: (e: any) => toast.error(e.message),
      },
    )
  }

  const processCode = async (data: string, source: EquipoResponse | null, currentSession: number) => {
    if (scanningLocked.current) return false
    scanningLocked.current = true
    const equipoId = data.trim()
    if (!equipoId) {
      setScannerError("El código QR no contiene un equipo válido")
      return false
    }
    const existing = links.find((link) => link.equipoId === equipoId)
    if (source?.id === equipoId) {
      setScannerError(`"${source.nombre}" es el equipo que se reemplazará`)
      return false
    }
    if (existing) {
      setScannerError(`"${existing.equipo.nombre}" ya está en esta división`)
      return false
    }
    try {
      const target = await teamApi.getById(equipoId)
      if (session.current !== currentSession) return false
      if (source) {
        setPendingReplacement({ source, target })
        setScannerOpen(false)
        setScannerError("")
        scanningLocked.current = false
      } else {
        handleAssign(equipoId)
        handleScannerClose()
      }
      return true
    } catch (error: any) {
      if (session.current !== currentSession) return false
      setScannerError(error?.response?.status === 404 ? "No se encontró ningún equipo con ese código" : (error.message || "No se pudo validar el equipo"))
      return false
    }
  }

  const handleBarcodeScanned = ({ data }: BarcodeScanningResult) => processCode(data, replacementSource, session.current)

  const handleScannerRetry = () => {
    session.current += 1
    setScannerError("")
    scanningLocked.current = false
  }

  const handleScannerClose = () => {
    session.current += 1
    setScannerOpen(false)
    setScannerError("")
    scanningLocked.current = false
    if (!pendingReplacement) setReplacementSource(null)
  }

  const prepareSession = (source?: EquipoResponse) => {
    session.current += 1
    setScannerError("")
    scanningLocked.current = false
    setReplacementSource(source ?? null)
    setPendingReplacement(null)
    return session.current
  }

  const handleScannerOpen = (source?: EquipoResponse) => {
    prepareSession(source)
    setScannerOpen(true)
  }

  const handleGalleryOpen = async (source?: EquipoResponse) => {
    if (galleryLocked.current) return false
    galleryLocked.current = true
    const currentSession = prepareSession(source)
    try {
      // The system photo picker grants access to the selected image without full-library permission.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        allowsMultipleSelection: false,
        quality: 1,
      })
      if (session.current !== currentSession || result.canceled) return false
      const codes = await scanFromURLAsync(result.assets[0].uri, ["qr"])
      if (session.current !== currentSession) return false
      const distinctCodes = [...new Set(codes.map((code) => code.data.trim()))]
      if (distinctCodes.length === 0) {
        setScannerError("No se encontró un QR legible. Elige otra imagen donde el código se vea completo y de cerca.")
        return false
      }
      if (distinctCodes.length > 1) {
        setScannerError("La imagen contiene varios códigos QR. Elige una imagen con un solo código.")
        return false
      }
      return await processCode(distinctCodes[0], source ?? null, currentSession)
    } catch {
      if (session.current === currentSession) setScannerError("No se pudo abrir o leer la imagen. Intenta seleccionar otra.")
      return false
    } finally {
      galleryLocked.current = false
    }
  }

  const confirmReplacement = () => {
    if (!pendingReplacement || replaceTeam.isPending) return
    replaceTeam.mutate(
      { divisionId, equipoActualId: pendingReplacement.source.id, equipoNuevoId: pendingReplacement.target.id },
      {
        onSuccess: () => {
          toast.success("Equipo reemplazado")
          setPendingReplacement(null)
          setReplacementSource(null)
        },
        onError: (error: Error) => toast.error(error.message),
      },
    )
  }

  const cancelReplacement = () => {
    if (replaceTeam.isPending) return
    setPendingReplacement(null)
    setReplacementSource(null)
    setScannerError("")
    scanningLocked.current = false
  }

  return {
    scannerOpen,
    scannerError,
    scannerMode: replacementSource ? "replacement" as const : "assign" as const,
    pendingReplacement,
    assignTeamIsPending: assignTeam.isPending,
    replaceTeamIsPending: replaceTeam.isPending,
    handleBarcodeScanned,
    handleScannerRetry,
    handleScannerClose,
    handleScannerOpen,
    handleGalleryOpen,
    confirmReplacement,
    cancelReplacement,
  }
}
