import { Text, TouchableOpacity, View } from 'react-native'
import { MaterialIcons } from '@expo/vector-icons'
import { Fonts, Gap, Pad, Radius, usePalette } from '@/constants/theme'
import type { ParticipacionInput, ScorerCandidate } from '../scoring'
import { tarjetaLabel, type TarjetaInput } from '../discipline'
import { RegistrationTeamHeader, RegistrationPlayerIdentity, compareRegistrationPlayers } from './MatchRegistrationIdentity'

interface Props {
  localName: string
  visitorName: string
  localPlayers: ScorerCandidate[]
  visitorPlayers: ScorerCandidate[]
  participaciones: ParticipacionInput[]
  tarjetas: TarjetaInput[]
  onChange?: (rows: TarjetaInput[]) => void
  disabled?: boolean
  readOnly?: boolean
  expanded: boolean
  onToggle: () => void
}

export default function TarjetasEditor(props: Props) {
  const palette = usePalette()
  const setCard = (participant: ParticipacionInput, amarillas: number, rojaDirecta: boolean) => {
    const rest = props.tarjetas.filter((row) => row.jugadorId !== participant.jugadorId)
    props.onChange?.(amarillas > 0 || rojaDirecta ? [...rest, { ...participant, amarillas, rojaDirecta }] : rest)
  }
  return (
    <View style={{ gap: Gap.sm, borderRadius: Radius.xl, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface, overflow: 'hidden' }}>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: props.expanded }} onPress={props.onToggle} style={{ flexDirection: 'row', alignItems: 'center', gap: Gap.md, padding: Pad.base }}>
        <MaterialIcons name="style" size={24} color={palette.warning} />
        <View style={{ flex: 1 }}><Text style={{ color: palette.text, fontFamily: Fonts.semiBold }}>Tarjetas</Text><Text style={{ color: palette.textMuted, fontFamily: Fonts.sans, fontSize: 11 }}>{props.readOnly ? 'Captura desactivada. Se conserva el historial de tarjetas.' : 'Amarillas y expulsiones de los jugadores con asistencia.'}</Text></View>
        <MaterialIcons name={props.expanded ? 'expand-less' : 'expand-more'} size={22} color={palette.textMuted} />
      </TouchableOpacity>
      {props.expanded ? <View style={{ gap: Gap.md, padding: Pad.md, borderTopWidth: 1, borderTopColor: palette.border }}>
        {(['LOCAL', 'VISITANTE'] as const).map((side) => {
          const players = side === 'LOCAL' ? props.localPlayers : props.visitorPlayers
          const participants = props.participaciones.filter((row) => row.ladoMarcador === side)
            .sort((a, b) => compareRegistrationPlayers(players.find((p) => p.id === a.jugadorId), players.find((p) => p.id === b.jugadorId)))
          const visible = props.readOnly ? participants.filter((row) => props.tarjetas.some((card) => card.jugadorId === row.jugadorId && card.ladoMarcador === side)) : participants
          return <View key={side} style={{ gap: Gap.sm }}>
            <RegistrationTeamHeader side={side} name={side === 'LOCAL' ? props.localName : props.visitorName} />
            {visible.length === 0 ? <Text style={{ color: palette.textMuted, fontSize: 12 }}>{props.readOnly ? 'Sin tarjetas registradas.' : 'Registra la asistencia para asignar tarjetas.'}</Text> : null}
            {visible.map((participant) => {
              const player = players.find((row) => row.id === participant.jugadorId)
              const card = props.tarjetas.find((row) => row.jugadorId === participant.jugadorId && row.ladoMarcador === side) ?? { amarillas: 0, rojaDirecta: false }
              const expelled = card.amarillas === 2 || card.rojaDirecta
              return <View key={participant.jugadorId} style={{ gap: Gap.sm, padding: Pad.md, backgroundColor: palette.surfaceLight, borderRadius: Radius.lg }}>
                <View style={{ flexDirection: 'row' }}><RegistrationPlayerIdentity player={player} /></View>
                <Text selectable style={{ color: expelled ? palette.danger : palette.warning, fontSize: 12 }}>{tarjetaLabel(card)}</Text>
                {!props.readOnly ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Gap.sm }}>
                  {[0, 1, 2].map((count) => <TouchableOpacity key={count} accessibilityRole="button" accessibilityLabel={`${count} amarillas para ${player?.nombre ?? 'jugador'}`} accessibilityState={{ selected: card.amarillas === count, disabled: props.disabled }} disabled={props.disabled} onPress={() => setCard(participant, count, count === 2 ? false : card.rojaDirecta)} style={{ minHeight: 44, padding: Pad.sm, borderRadius: Radius.md, backgroundColor: card.amarillas === count ? palette.warning10 : palette.surface, borderWidth: 1, borderColor: card.amarillas === count ? palette.warning : palette.border, opacity: props.disabled ? 0.5 : 1 }}><Text style={{ color: palette.text }}>{count} amarillas</Text></TouchableOpacity>)}
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Roja directa para ${player?.nombre ?? 'jugador'}`} accessibilityState={{ selected: card.rojaDirecta, disabled: props.disabled }} disabled={props.disabled} onPress={() => setCard(participant, card.amarillas === 2 ? 1 : card.amarillas, !card.rojaDirecta)} style={{ minHeight: 44, padding: Pad.sm, borderRadius: Radius.md, backgroundColor: card.rojaDirecta ? palette.danger10 : palette.surface, borderWidth: 1, borderColor: card.rojaDirecta ? palette.danger : palette.border, opacity: props.disabled ? 0.5 : 1 }}><Text style={{ color: palette.danger }}>Roja directa</Text></TouchableOpacity>
                </View> : null}
              </View>
            })}
          </View>
        })}
      </View> : null}
    </View>
  )
}
