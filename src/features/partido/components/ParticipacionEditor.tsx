import { useState } from "react"
import { Text, TouchableOpacity, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Fonts, Gap, Pad, usePalette, Radius } from "@/constants/theme"
import { BottomSheetFlatList } from "@gorhom/bottom-sheet"
import AppBottomSheetModal from "@/shared/components/AppBottomSheetModal"
import { isParticipant, toggleParticipacion, type ParticipacionInput, type ScoreSide, type ScorerCandidate } from "../scoring"
import type { Suspension } from '../discipline'
import { useToast } from '@/shared/components/Toast'
import { RegistrationTeamHeader, RegistrationPlayerIdentity, compareRegistrationPlayers } from "./MatchRegistrationIdentity"

interface Props {
  localName: string
  visitorName: string
  localPlayers: ScorerCandidate[]
  visitorPlayers: ScorerCandidate[]
  participaciones: ParticipacionInput[]
  onChange: (participaciones: ParticipacionInput[]) => void
  disabled?: boolean
  readOnly?: boolean
  expanded: boolean
  onToggle: () => void
  /**
   * Partidos de liga por jugador y el mínimo que la división exige para alinear en eliminatorias.
   * Se pasan **solo en partidos del cuadro**: sirven para ver quién no llega antes de intentar
   * guardar, en vez de descubrirlo con el error del servidor.
   */
  partidosPorJugador?: Record<string, number>
  minimoEliminatoria?: number
  suspendidos?: Suspension[]
  allowSelectingSuspended?: boolean
}

export default function ParticipacionEditor(props: Props) {
  const Palette = usePalette()
  const toast = useToast()
  const [pickerSide, setPickerSide] = useState<ScoreSide | null>(null)
  const readOnly = props.readOnly ?? false
  const blocked = props.disabled ?? false
  const total = props.participaciones.length
  const minimo = props.minimoEliminatoria ?? 0
  /** `null` cuando la división no exige mínimo: ahí no hay nada que marcar. */
  const partidosDe = (jugadorId: string): number | null =>
    minimo > 0 ? (props.partidosPorJugador?.[jugadorId] ?? 0) : null

  const toggle = (side: ScoreSide, playerId: string) => {
    if (!isParticipant(props.participaciones, side, playerId) && props.suspendidos?.some((row) => row.jugadorId === playerId)) {
      const message = 'Este jugador fue expulsado en el partido anterior y está suspendido para este encuentro.'
      if (!props.allowSelectingSuspended) { toast.error(message); return }
      toast.info(`${message} El dueño deberá autorizarlo al guardar.`)
    }
    props.onChange(toggleParticipacion(props.participaciones, side, playerId))
  }

  const renderSide = (side: ScoreSide, name: string, players: ScorerCandidate[]) => {
    const rows = props.participaciones.filter((item) => item.ladoMarcador === side)
      .sort((a, b) => compareRegistrationPlayers(players.find((p) => p.id === a.jugadorId), players.find((p) => p.id === b.jugadorId)))
    return (
      <View style={{ gap: Gap.sm, padding: Pad.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.border }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: Gap.sm }}>
          <View style={{ flex: 1 }}>
            <RegistrationTeamHeader side={side} name={name} />
            <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 11 }}>{rows.length} asistencia{rows.length === 1 ? "" : "s"}</Text>
          </View>
          {!readOnly ? (
            <TouchableOpacity disabled={props.disabled || players.length === 0} onPress={() => setPickerSide(side)} style={{ flexDirection: "row", alignItems: "center", gap: 4, padding: Pad.sm, opacity: props.disabled || players.length === 0 ? 0.4 : 1 }}>
              <MaterialIcons name="checklist" size={18} color={Palette.cyan} />
              <Text style={{ color: Palette.cyan, fontFamily: Fonts.medium, fontSize: 12 }}>Pasar asistencia</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {!readOnly && players.length === 0 ? <Text selectable style={{ color: Palette.warning, fontFamily: Fonts.sans, fontSize: 12 }}>Este equipo no tiene jugadores inscritos en la división. Agrega su plantel para registrar asistencias, goleadores y tarjetas.</Text> : null}
        {rows.map((row) => {
          const player = players.find((item) => item.id === row.jugadorId)
          return (
            <View key={row.jugadorId} style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
              <RegistrationPlayerIdentity player={player} />
              {(() => {
                const jugados = partidosDe(row.jugadorId)
                if (jugados == null || jugados >= minimo) return null
                return <Text style={{ color: Palette.danger, fontFamily: Fonts.semiBold, fontSize: 11 }}>{jugados}/{minimo}</Text>
              })()}
              {props.suspendidos?.some((item) => item.jugadorId === row.jugadorId) ? <Text style={{ color: Palette.danger, fontSize: 11 }}>Suspendido por expulsión</Text> : null}
              {!readOnly ? (
                <TouchableOpacity accessibilityLabel={`Quitar participación a ${player?.nombre ?? "jugador"}`} disabled={props.disabled} onPress={() => toggle(side, row.jugadorId)} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: Palette.surface }}><MaterialIcons name="remove" size={18} color={Palette.textSecondary} /></TouchableOpacity>
              ) : null}
            </View>
          )
        })}
        {rows.length === 0 ? (
          <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>Sin jugadores registrados.</Text>
        ) : null}
      </View>
    )
  }

  const pickerPlayers = pickerSide === "LOCAL" ? props.localPlayers : props.visitorPlayers
  const selectedCount = props.participaciones.filter((item) => item.ladoMarcador === pickerSide).length
  const unselectedPlayers = pickerPlayers.filter((player) =>
    !isParticipant(props.participaciones, pickerSide!, player.id)
    && !props.suspendidos?.some((row) => row.jugadorId === player.id),
  )
  const selectAll = () => {
    if (!pickerSide || blocked || readOnly || unselectedPlayers.length === 0) return
    props.onChange([
      ...props.participaciones,
      ...unselectedPlayers.map((player) => ({ ladoMarcador: pickerSide, jugadorId: player.id })),
    ])
  }
  return (
    <View style={{ gap: Gap.sm, backgroundColor: Palette.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: props.expanded ? Palette.cyan : Palette.border, overflow: "hidden" }}>
      <TouchableOpacity activeOpacity={0.7} onPress={props.onToggle} accessibilityRole="button" accessibilityState={{ expanded: props.expanded }} accessibilityLabel={`Participantes, ${total} registrados`} style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, padding: Pad.base }}>
        <View style={{ width: 38, height: 38, borderRadius: Radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: Palette.cyan10 }}>
          <MaterialIcons name="groups" size={20} color={Palette.cyan} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 14 }}>Asistencias</Text>
          <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 11 }}>{readOnly ? "Jugadores que participaron en el partido." : "Selecciona a los jugadores que participaron en el partido."}</Text>
        </View>
        {total > 0 ? (
          <View style={{ backgroundColor: Palette.cyan, borderRadius: Radius.full, minWidth: 22, height: 22, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: Palette.onAccent }}>{total}</Text>
          </View>
        ) : null}
        <MaterialIcons name={props.expanded ? "expand-less" : "expand-more"} size={22} color={Palette.textMuted} />
      </TouchableOpacity>
      {props.expanded ? (
        <View style={{ gap: Gap.md, padding: Pad.md, paddingTop: Pad.sm, borderTopWidth: 1, borderTopColor: Palette.border }}>
          {renderSide("LOCAL", props.localName, props.localPlayers)}
          {renderSide("VISITANTE", props.visitorName, props.visitorPlayers)}
        </View>
      ) : null}
      <AppBottomSheetModal visible={pickerSide !== null && props.expanded && !blocked && !readOnly} onClose={() => setPickerSide(null)} title="Pasar asistencia" snapPoints={["75%"]} scrollable={false} stackBehavior="push">
        {pickerSide ? <RegistrationTeamHeader side={pickerSide} name={pickerSide === "LOCAL" ? props.localName : props.visitorName} /> : null}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Gap.sm }}>
          <Text accessibilityLiveRegion="polite" style={{ flex: 1, color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 13, fontVariant: ["tabular-nums"] }}>{selectedCount} de {pickerPlayers.length} seleccionados</Text>
          <TouchableOpacity accessibilityRole="button" disabled={blocked || readOnly || unselectedPlayers.length === 0} onPress={selectAll} style={{ padding: Pad.sm, minHeight: 44, justifyContent: "center", opacity: blocked || readOnly || unselectedPlayers.length === 0 ? 0.4 : 1 }}>
            <Text style={{ color: Palette.cyan, fontFamily: Fonts.semiBold, fontSize: 13 }}>Marcar todos</Text>
          </TouchableOpacity>
        </View>
        {pickerPlayers.some((player) => props.suspendidos?.some((row) => row.jugadorId === player.id)) ? <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 11 }}>«Marcar todos» omite a los suspendidos.</Text> : null}
        {/* BottomSheetFlatList, no FlatList: dentro de una hoja de @gorhom/bottom-sheet el gesto
            de scroll se lo queda la hoja y la lista no se desplaza. */}
        <BottomSheetFlatList
          style={{ flex: 1 }}
          data={[...pickerPlayers].sort(compareRegistrationPlayers)}
          extraData={props.participaciones}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={<Text style={{ color: Palette.textMuted, textAlign: "center", padding: Pad.lg }}>Este equipo no tiene jugadores inscritos en la división.</Text>}
          renderItem={({ item }) => {
            const selected = pickerSide != null && isParticipant(props.participaciones, pickerSide, item.id)
            return (
            <TouchableOpacity accessibilityRole="checkbox" accessibilityLabel={`${item.dorsal != null ? `Número ${item.dorsal}, ` : ""}${item.nombre}`} accessibilityState={{ checked: selected, disabled: blocked || readOnly }} disabled={blocked || readOnly} onPress={() => { if (pickerSide && !blocked && !readOnly) toggle(pickerSide, item.id) }} style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, padding: Pad.md, borderBottomWidth: 1, borderBottomColor: Palette.border, backgroundColor: selected ? Palette.cyan10 : undefined, opacity: blocked || readOnly ? 0.4 : 1 }}>
              <View style={{ flex: 1 }}>
                <RegistrationPlayerIdentity player={item} />
                {props.suspendidos?.some((row) => row.jugadorId === item.id) ? <Text style={{ color: Palette.danger, fontFamily: Fonts.semiBold, fontSize: 11 }}>Suspendido: fue expulsado en el partido anterior</Text> : null}
                {(() => { const jugados = partidosDe(item.id); if (jugados == null) return null; const alcanza = jugados >= minimo; return <Text style={{ color: alcanza ? Palette.textMuted : Palette.danger, fontFamily: Fonts.sans, fontSize: 11, marginTop: 2 }}>{alcanza ? `${jugados} partidos` : `Solo ${jugados} de ${minimo} partidos`}</Text> })()}
              </View>
              <MaterialIcons name={selected ? "check-box" : "check-box-outline-blank"} size={24} color={selected ? Palette.cyan : Palette.textMuted} />
            </TouchableOpacity>
            )
          }}
        />
        <TouchableOpacity accessibilityRole="button" onPress={() => setPickerSide(null)} style={{ minHeight: 48, padding: Pad.md, alignItems: "center", justifyContent: "center", borderRadius: Radius.lg, backgroundColor: Palette.cyan }}>
          <Text style={{ color: Palette.onAccent, fontFamily: Fonts.semiBold, fontSize: 14 }}>Listo</Text>
        </TouchableOpacity>
      </AppBottomSheetModal>
    </View>
  )
}
