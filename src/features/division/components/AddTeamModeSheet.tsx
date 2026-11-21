import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { useRef, useState } from "react"
import AppBottomSheetModal from "@/shared/components/AppBottomSheetModal"
import { Fonts, Gap, Pad, usePalette, Radius } from "@/constants/theme"

interface TeamItem {
  id: string
  nombre: string
}

interface Props {
  visible: boolean
  assignedTeams: TeamItem[]
  onAddNew: (method: "camera" | "gallery") => Promise<boolean>
  onReplace: (teamId: string, method: "camera" | "gallery") => Promise<boolean>
  scannerError?: string
  onClearError: () => void
  onClose: () => void
}

function ModeOption({ icon, title, subtitle, onPress, disabled = false }: {
  icon: keyof typeof MaterialIcons.glyphMap
  title: string
  subtitle: string
  onPress: () => void
  disabled?: boolean
}) {
  const Palette = usePalette()
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      disabled={disabled}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, padding: Pad.base, borderRadius: Radius.lg, backgroundColor: Palette.surfaceLight, borderWidth: 1, borderColor: Palette.border }}
    >
      <View style={{ width: 40, height: 40, borderRadius: Radius.full, alignItems: "center", justifyContent: "center", backgroundColor: Palette.cyan10 }}>
        <MaterialIcons name={icon} size={22} color={Palette.cyan} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 15 }}>{title}</Text>
        <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17 }}>{subtitle}</Text>
      </View>
      <MaterialIcons name="chevron-right" size={22} color={Palette.textMuted} />
    </TouchableOpacity>
  )
}

export default function AddTeamModeSheet({ visible, assignedTeams, onAddNew, onReplace, onClose, scannerError, onClearError }: Props) {
  const Palette = usePalette()
  const [selectingTeam, setSelectingTeam] = useState(false)
  const [reading, setReading] = useState(false)
  const [readerTarget, setReaderTarget] = useState<TeamItem | "new" | null>(null)
  const readingLocked = useRef(false)

  const chooseReader = async (method: "camera" | "gallery") => {
    if (!readerTarget || readingLocked.current) return
    readingLocked.current = true
    setReading(true)
    try {
      const completed = readerTarget === "new"
        ? await onAddNew(method)
        : await onReplace(readerTarget.id, method)
      if (completed) onClose()
    } finally {
      readingLocked.current = false
      setReading(false)
    }
  }

  return (
    <AppBottomSheetModal
      visible={visible}
      onClose={onClose}
      title={readerTarget ? "Leer código QR" : selectingTeam ? "Equipo a reemplazar" : "Agregar equipo"}
      snapPoints={[selectingTeam && !readerTarget ? "75%" : "50%"]}
      dismissible={!reading}
    >
      {/* La hoja ya es scrollable; una lista RN anidada rompería el gesto. */}
      <View style={{ gap: Gap.sm }}>
        {readerTarget ? (
          <>
            <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19 }}>
              {readerTarget === "new" ? "Elige cómo leer el QR del equipo que agregarás." : `Reemplazar a "${readerTarget.nombre}". Elige cómo leer el QR del equipo reemplazante.`}
            </Text>
            <ModeOption icon="qr-code-scanner" title="Escanear con cámara" subtitle="Apunta la cámara al código QR del equipo." disabled={reading} onPress={() => { void chooseReader("camera") }} />
            <ModeOption icon="photo-library" title="Elegir desde galería" subtitle="Lee el QR de una foto o captura de pantalla." disabled={reading} onPress={() => { void chooseReader("gallery") }} />
            {reading ? (
              <View style={{ flexDirection: "row", justifyContent: "center", gap: Gap.sm, paddingVertical: Pad.md }}>
                <ActivityIndicator color={Palette.cyan} />
                <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.medium }}>Leyendo QR…</Text>
              </View>
            ) : scannerError ? (
              <Text accessibilityRole="alert" style={{ color: Palette.danger, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19 }}>{scannerError}</Text>
            ) : null}
            <TouchableOpacity disabled={reading} onPress={() => { onClearError(); setReaderTarget(null) }} style={{ alignItems: "center", paddingVertical: Pad.md, opacity: reading ? 0.5 : 1 }}>
              <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 14 }}>Volver</Text>
            </TouchableOpacity>
          </>
        ) : selectingTeam ? (
          <>
            <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19, marginBottom: Gap.sm }}>
              Selecciona el equipo actual. Después elige cómo leer el QR de quien ocupará su lugar.
            </Text>
            {assignedTeams.map((team) => (
              <TouchableOpacity
                key={team.id}
                activeOpacity={0.7}
                onPress={() => setReaderTarget(team)}
                style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, padding: Pad.md, borderRadius: Radius.md, backgroundColor: Palette.surfaceLight, borderWidth: 1, borderColor: Palette.border }}
              >
                <MaterialIcons name="groups" size={21} color={Palette.cyan} />
                <Text style={{ flex: 1, color: Palette.text, fontFamily: Fonts.medium, fontSize: 14 }}>{team.nombre}</Text>
                <MaterialIcons name="qr-code-scanner" size={20} color={Palette.textMuted} />
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={() => setSelectingTeam(false)} style={{ alignItems: "center", paddingVertical: Pad.md }}>
              <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 14 }}>Volver</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <ModeOption icon="group-add" title="Agregar equipo nuevo" subtitle="Incorpora otro equipo a la división mediante su QR." onPress={() => setReaderTarget("new")} />
            <ModeOption icon="published-with-changes" title="Reemplazar equipo existente" subtitle="Conserva la competencia y cambia al equipo que la ocupa." onPress={() => setSelectingTeam(true)} />
          </>
        )}
      </View>
    </AppBottomSheetModal>
  )
}
