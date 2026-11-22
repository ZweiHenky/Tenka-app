import { useState } from 'react'
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native'
import { Fonts, Gap, Pad, Radius, usePalette } from '@/constants/theme'
import AppBottomSheetModal from '@/shared/components/AppBottomSheetModal'
import MatchRegistrationEditor from './MatchRegistrationEditor'
import type { MatchRegistrationSettings } from '../utils/match-registration'

/** Mounted on each opening: failed saves retain the draft, reopening reads canonical settings. */
export default function MatchRegistrationSheet({ initial, faseLiga, pending, error, onSave, onClose }: {
  initial: MatchRegistrationSettings; faseLiga: boolean; pending: boolean; error: string | null
  onSave: (value: MatchRegistrationSettings) => void; onClose: () => void
}) {
  const palette = usePalette()
  const [draft, setDraft] = useState(initial)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  return <AppBottomSheetModal visible onClose={() => { if (!pending) onClose() }} title="Registro de partidos" snapPoints={['85%']} scrollable>
    <View style={{ gap: Gap.md }}>
      <MatchRegistrationEditor value={draft} onChange={setDraft} faseLiga={faseLiga} disabled={pending} />
      {error ? <Text selectable style={{ color: palette.danger }}>{error}</Text> : null}
      <TouchableOpacity accessibilityRole="button" disabled={pending || !dirty} onPress={() => onSave(draft)} style={{ minHeight: 48, borderRadius: Radius.lg, padding: Pad.md, backgroundColor: palette.cyan, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Gap.sm, opacity: pending || !dirty ? 0.5 : 1 }}>{pending ? <ActivityIndicator color={palette.onAccent} /> : null}<Text style={{ color: palette.onAccent, fontFamily: Fonts.semiBold }}>{pending ? 'Guardando…' : dirty ? 'Guardar cambios' : 'Sin cambios'}</Text></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" disabled={pending} onPress={onClose} style={{ padding: Pad.md, minHeight: 44 }}><Text style={{ color: palette.textSecondary, textAlign: 'center' }}>Cancelar</Text></TouchableOpacity>
    </View>
  </AppBottomSheetModal>
}
