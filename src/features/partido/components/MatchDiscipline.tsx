import { Text, View } from 'react-native'
import { Fonts, Gap, Pad, Radius, usePalette } from '@/constants/theme'
import type { PartidoParticipacion } from '../scoring'
import { tarjetaLabel, type Suspension } from '../discipline'

export default function MatchDiscipline({ participaciones = [], suspendidos = [] }: { participaciones?: PartidoParticipacion[]; suspendidos?: Suspension[] }) {
  const palette = usePalette()
  const cards = participaciones.filter((row) => (row.amarillas ?? 0) > 0 || row.rojaDirecta)
  if (cards.length === 0 && suspendidos.length === 0) return null
  return <View style={{ gap: Gap.md, padding: Pad.base, borderRadius: Radius.xl, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border }}>
    <Text style={{ color: palette.text, fontFamily: Fonts.semiBold }}>Tarjetas y suspensiones</Text>
    {cards.map((row) => <View key={`${row.ladoMarcador}:${row.jugadorId}`} style={{ gap: 3 }}><Text style={{ color: palette.text, fontFamily: Fonts.medium }}>{row.dorsal != null ? `#${row.dorsal} ` : ''}{row.jugadorNombre} · {row.equipoNombre}</Text><Text style={{ color: row.rojaDirecta || row.amarillas === 2 ? palette.danger : palette.warning }}>{tarjetaLabel(row)}</Text></View>)}
    {suspendidos.map((row) => <View key={`${row.partidoOrigenId}:${row.jugadorId}`} style={{ gap: 3 }}><Text style={{ color: palette.danger, fontFamily: Fonts.semiBold }}>{row.dorsal != null ? `#${row.dorsal} ` : ''}{row.jugadorNombre} · {row.equipoNombre}</Text><Text selectable style={{ color: palette.textSecondary, fontSize: 12 }}>Suspendido para este partido por {row.motivo === 'ROJA_DIRECTA' ? 'roja directa' : 'doble amarilla'} en el encuentro anterior.</Text></View>)}
  </View>
}
