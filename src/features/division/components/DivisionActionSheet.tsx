
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Radius, Pad, Gap, usePalette, Fonts } from "@/constants/theme"
import AppBottomSheetModal from "@/shared/components/AppBottomSheetModal"

interface Props {
  visible: boolean
  onClose: () => void
  isBorrador: boolean
  isEnCurso: boolean
  /** `FINALIZADA` o `CANCELADA`: el servidor rechaza toda escritura. */
  isSoloLectura: boolean
  estadoNombre: string
  tieneEliminatorias: boolean
  hasRondas: boolean
  /** El cuadro terminó: ya hay una final de la que sale un campeón. */
  cuadroCompleto: boolean
  nombreCampeon: string | null
  isPending: boolean
  onConfigureRegistration: () => void
  onPublish: () => void
  onRevertToBorrador: () => void
  onGeneratePlayoffs: () => void
  onDeletePlayoffs: () => void
  onAssignCampeon: () => void
  onRemoveCampeon: () => void
  onReabrir: () => void
  onReset: () => void
  dataLoading?: boolean
}

export default function DivisionActionSheet({
  visible,
  onClose,
  isBorrador,
  isEnCurso,
  isSoloLectura,
  estadoNombre,
  tieneEliminatorias,
  hasRondas,
  cuadroCompleto,
  nombreCampeon,
  isPending,
  onConfigureRegistration,
  onPublish,
  onRevertToBorrador,
  onGeneratePlayoffs,
  onDeletePlayoffs,
  onAssignCampeon,
  onRemoveCampeon,
  onReabrir,
  onReset,
  dataLoading,
}: Props) {
  const Palette = usePalette()

  return (
    <AppBottomSheetModal visible={visible} onClose={onClose} title="Opciones de división" snapPoints={["80%"]} scrollable>
      <View style={{ gap: Gap.md }}>
        {dataLoading ? <ActivityIndicator color={Palette.cyan} /> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm, paddingBottom: Pad.sm, borderBottomWidth: 1, borderBottomColor: Palette.border }}>
          <Text style={{ fontSize: 13, color: Palette.textSecondary, fontFamily: Fonts.sans }}>Estado actual:</Text>
          <View style={{ backgroundColor: isSoloLectura ? Palette.surfaceLight : isBorrador ? Palette.warning10 : Palette.cyan10, borderRadius: Radius.full, paddingHorizontal: Pad.md, paddingVertical: Pad.micro }}>
            <Text style={{ fontSize: 12, fontFamily: Fonts.semiBold, color: isSoloLectura ? Palette.textMuted : isBorrador ? Palette.warning : Palette.cyan }}>{estadoNombre}</Text>
          </View>
        </View>

        <TouchableOpacity accessibilityRole="button" onPress={onConfigureRegistration} disabled={isPending} style={{ flexDirection: 'row', alignItems: 'center', gap: Gap.md, padding: Pad.base, borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.border, backgroundColor: Palette.surfaceLight }}>
          <MaterialIcons name="fact-check" size={24} color={Palette.cyan} />
          <View style={{ flex: 1, gap: 3 }}><Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 15 }}>Configurar registro de partidos</Text><Text style={{ color: Palette.textSecondary, fontSize: 12 }}>Asistencias, goleadores, tarjetas y mínimo para eliminatorias.</Text></View>
          <MaterialIcons name="chevron-right" size={22} color={Palette.textMuted} />
        </TouchableOpacity>

        {isBorrador ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onPublish}
            disabled={isPending}
            style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, padding: Pad.base, borderWidth: 1, borderColor: Palette.border, opacity: isPending ? 0.6 : 1 }}
          >
            <View style={{ width: 40, height: 40, borderRadius: Radius.md, backgroundColor: Palette.success, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="publish" size={22} color={Palette.dark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: Palette.text, fontSize: 15, fontFamily: Fonts.semiBold }}>Publicar división</Text>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.sans, marginTop: 2 }}>Hacer visible para los usuarios</Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={Palette.textMuted} />
          </TouchableOpacity>
        ) : null}

        {isEnCurso ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onRevertToBorrador}
            disabled={isPending}
            style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, padding: Pad.base, borderWidth: 1, borderColor: Palette.border, opacity: isPending ? 0.6 : 1 }}
          >
            <View style={{ width: 40, height: 40, borderRadius: Radius.md, backgroundColor: Palette.warning, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="unpublished" size={22} color={Palette.onAccent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: Palette.text, fontSize: 15, fontFamily: Fonts.semiBold }}>Regresar a borrador</Text>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.sans, marginTop: 2 }}>Ocultar de los usuarios</Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={Palette.textMuted} />
          </TouchableOpacity>
        ) : null}

        {isSoloLectura ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onReabrir}
            disabled={isPending}
            style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, padding: Pad.base, borderWidth: 1, borderColor: Palette.border, opacity: isPending ? 0.6 : 1 }}
          >
            <View style={{ width: 40, height: 40, borderRadius: Radius.md, backgroundColor: Palette.success, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="lock-open" size={22} color={Palette.dark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: Palette.text, fontSize: 15, fontFamily: Fonts.semiBold }}>Reabrir división</Text>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.sans, marginTop: 2 }}>Vuelve a En Curso para poder corregir resultados</Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={Palette.textMuted} />
          </TouchableOpacity>
        ) : null}

        {tieneEliminatorias && !dataLoading && !hasRondas ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onGeneratePlayoffs}
            style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, padding: Pad.base, borderWidth: 1, borderColor: Palette.border }}
          >
            <View style={{ width: 40, height: 40, borderRadius: Radius.md, backgroundColor: Palette.cyan, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="emoji-events" size={22} color={Palette.dark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: Palette.text, fontSize: 15, fontFamily: Fonts.semiBold }}>Generar eliminatorias</Text>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.sans, marginTop: 2 }}>Crear rondas y cruces</Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={Palette.textMuted} />
          </TouchableOpacity>
        ) : null}

        {/* Visible en cuanto hay cuadro, pero deshabilitada hasta que la final tenga resultado:
            escondida no se descubría que la función existe, y habilitada solo llevaría al 422. */}
        {!dataLoading && hasRondas ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onAssignCampeon}
            disabled={!cuadroCompleto}
            style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, padding: Pad.base, borderWidth: 1, borderColor: Palette.border, opacity: cuadroCompleto ? 1 : 0.5 }}
          >
            <View style={{ width: 40, height: 40, borderRadius: Radius.md, backgroundColor: cuadroCompleto ? Palette.warning : Palette.surface, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="workspace-premium" size={22} color={cuadroCompleto ? Palette.dark : Palette.textMuted} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: cuadroCompleto ? Palette.text : Palette.textMuted, fontSize: 15, fontFamily: Fonts.semiBold }}>{nombreCampeon ? "Editar campeón" : "Asignar campeón"}</Text>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.sans, marginTop: 2 }} numberOfLines={1}>
                {cuadroCompleto ? nombreCampeon ?? "Elige al ganador del torneo" : "Termina la final para poder asignarlo"}
              </Text>
            </View>
            {cuadroCompleto ? <MaterialIcons name="chevron-right" size={20} color={Palette.textMuted} /> : null}
          </TouchableOpacity>
        ) : null}

        <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, paddingTop: Pad.sm }}>
          <View style={{ flex: 1, height: 1, backgroundColor: Palette.danger }} />
          <Text style={{ color: Palette.danger, fontSize: 11, fontFamily: Fonts.semiBold, textTransform: "uppercase", letterSpacing: 0.5 }}>Zona de riesgo</Text>
          <View style={{ flex: 1, height: 1, backgroundColor: Palette.danger }} />
        </View>

        {!dataLoading && hasRondas ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onDeletePlayoffs}
            style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, padding: Pad.base, borderWidth: 1, borderColor: Palette.danger }}
          >
            <View style={{ width: 40, height: 40, borderRadius: Radius.md, backgroundColor: Palette.danger, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="delete-outline" size={22} color={Palette.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: Palette.danger, fontSize: 15, fontFamily: Fonts.semiBold }}>Eliminar eliminatorias</Text>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.sans, marginTop: 2 }}>Borra todas las rondas y cruces</Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={Palette.textMuted} />
          </TouchableOpacity>
        ) : null}

        {!dataLoading && nombreCampeon ? (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={onRemoveCampeon}
            style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, padding: Pad.base, borderWidth: 1, borderColor: Palette.danger }}
          >
            <View style={{ width: 40, height: 40, borderRadius: Radius.md, backgroundColor: Palette.danger, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="delete-outline" size={22} color={Palette.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: Palette.danger, fontSize: 15, fontFamily: Fonts.semiBold }}>Quitar campeón</Text>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.sans, marginTop: 2 }}>La división queda sin ganador</Text>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={Palette.textMuted} />
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={onReset}
          style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, padding: Pad.base, borderWidth: 1, borderColor: Palette.danger }}
        >
          <View style={{ width: 40, height: 40, borderRadius: Radius.md, backgroundColor: Palette.danger, alignItems: "center", justifyContent: "center" }}>
            <MaterialIcons name="restart-alt" size={22} color={Palette.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: Palette.danger, fontSize: 15, fontFamily: Fonts.semiBold }}>Reiniciar división</Text>
            <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.sans, marginTop: 2 }}>Borra jornadas, partidos y estadísticas</Text>
          </View>
          <MaterialIcons name="chevron-right" size={20} color={Palette.textMuted} />
        </TouchableOpacity>
      </View>
    </AppBottomSheetModal>
  )
}
