import { Switch, Text, TouchableOpacity, View } from 'react-native'
import { Fonts, Gap, Pad, Radius, usePalette } from '@/constants/theme'
import { matchRegistration, type MatchRegistrationSettings } from '../utils/match-registration'

interface Props {
  value: MatchRegistrationSettings
  onChange: (value: MatchRegistrationSettings) => void
  disabled?: boolean
  faseLiga: boolean
}

export default function MatchRegistrationEditor({ value, onChange, disabled = false, faseLiga }: Props) {
  const palette = usePalette()
  const active = matchRegistration(value)
  const toggle = (key: 'registrarParticipaciones' | 'registrarGoleo' | 'registrarTarjetas', enabled: boolean) => onChange({ ...value, [key]: enabled })
  return <View style={{ gap: Gap.md }}>
    <Text style={{ color: palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13 }}>Primero inscribe el plantel de cada equipo en la división. Después registra quién jugó y asigna sus goles y tarjetas.</Text>
    {([
      { key: 'registrarParticipaciones', title: 'Registrar asistencias', description: 'Selecciona a los jugadores que participaron. Sin asistencias solo se captura el marcador.', enabled: active.asistencias, dependent: false },
      { key: 'registrarGoleo', title: 'Registrar goleadores', description: 'Asigna goles solo a quienes asistieron y muestra la tabla de goleo.', enabled: active.goleadores, dependent: true },
      { key: 'registrarTarjetas', title: 'Registrar tarjetas', description: 'Amarillas y rojas solo para asistentes. Una expulsión suspende un partido oficial.', enabled: active.tarjetas, dependent: true },
    ] as const).map((option) => {
      const blocked = disabled || (option.dependent && !active.asistencias)
      return <View key={option.key} style={{ flexDirection: 'row', alignItems: 'center', gap: Gap.md, padding: Pad.md, borderRadius: Radius.lg, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surfaceLight }}>
        <View style={{ flex: 1, gap: 4 }}><Text style={{ color: palette.text, fontFamily: Fonts.semiBold }}>{option.title}</Text><Text style={{ color: palette.textSecondary, fontSize: 12 }}>{option.description}</Text>{option.dependent && !active.asistencias ? <Text style={{ color: palette.textMuted, fontSize: 12 }}>Activa el registro de asistencias para usar esta función.</Text> : null}</View>
        <Switch accessibilityLabel={option.title} value={option.enabled} disabled={blocked} onValueChange={(enabled) => toggle(option.key, enabled)} trackColor={{ false: palette.dark60, true: palette.cyan }} thumbColor={palette.white} />
      </View>
    })}
    {faseLiga ? <View style={{ padding: Pad.md, borderRadius: Radius.lg, borderWidth: 1, borderColor: palette.border, gap: Gap.sm }}>
      <Text style={{ color: palette.text, fontFamily: Fonts.semiBold }}>Mínimo de asistencias para eliminatorias</Text>
      <Text style={{ color: palette.textSecondary, fontSize: 12 }}>{!active.asistencias ? 'Requiere asistencias activadas. Tu preferencia se conserva.' : value.minPartidosEliminatoria === 0 ? 'Sin mínimo de partidos de liga para participar en eliminatorias.' : 'Partidos de liga que el jugador debe haber disputado para participar en eliminatorias.'}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Gap.md }}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Bajar mínimo de asistencias" disabled={disabled || !active.asistencias || value.minPartidosEliminatoria === 0} onPress={() => onChange({ ...value, minPartidosEliminatoria: Math.max(0, value.minPartidosEliminatoria - 1) })} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceLight, borderRadius: Radius.md, opacity: disabled || !active.asistencias || value.minPartidosEliminatoria === 0 ? 0.4 : 1 }}><Text style={{ color: palette.text, fontSize: 22 }}>−</Text></TouchableOpacity>
        <Text accessibilityLabel={`${active.minimo} asistencias mínimas`} style={{ color: palette.text, fontFamily: Fonts.semiBold, fontVariant: ['tabular-nums'] }}>{active.minimo}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Subir mínimo de asistencias" disabled={disabled || !active.asistencias || value.minPartidosEliminatoria === 99} onPress={() => onChange({ ...value, minPartidosEliminatoria: Math.min(99, value.minPartidosEliminatoria + 1) })} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceLight, borderRadius: Radius.md, opacity: disabled || !active.asistencias || value.minPartidosEliminatoria === 99 ? 0.4 : 1 }}><Text style={{ color: palette.text, fontSize: 22 }}>+</Text></TouchableOpacity>
      </View>
    </View> : null}
    <Text style={{ color: palette.textMuted, fontSize: 12 }}>Desactivar la captura conserva las preferencias y el historial. Las expulsiones anteriores mantienen sus suspensiones pendientes.</Text>
  </View>
}
