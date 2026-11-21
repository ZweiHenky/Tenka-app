import { Text, TouchableOpacity, View, Switch } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"
import type { LigaCanchaRef } from "@/domain/interfaces/league"
import type { CourtFormEntry } from "@/features/division/utils/division-form"
import { courtScheduleSummary } from "@/features/division/utils/form-schedule-summary"
import { SelectField } from "@/shared/components/SelectField"
import { TimeRangePicker } from "@/shared/components/TimeRangePicker"
import FormFieldError from "@/shared/components/FormFieldError"
import DivisionDaysPicker from "./DivisionDaysPicker"

interface Props {
  court: LigaCanchaRef
  entry: CourtFormEntry
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  onChange: (patch: Partial<CourtFormEntry>) => void
  onCopy: (sourceId: string) => void
  copyOptions: { id: string; nombre: string }[]
  duration: number
  pause: number
  error?: string
}

export default function DivisionCourtScheduleEditor({ court, entry, expanded, onExpandedChange, onChange, onCopy, copyOptions, duration, pause, error }: Props) {
  const Palette = usePalette()
  return (
    <View style={{ borderWidth: 1, borderColor: error ? Palette.danger : Palette.border, borderRadius: Radius.lg, padding: Pad.md, gap: Gap.md, backgroundColor: Palette.surface }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Horario de ${court.nombre}`}
          accessibilityState={{ expanded: entry.juega && expanded }}
          onPress={() => onExpandedChange(!expanded)}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", minHeight: 48, gap: Gap.sm }}
        >
          <View style={{ flex: 1, gap: Gap.micro }}>
            <Text style={{ fontFamily: Fonts.semiBold, color: Palette.text, fontSize: 15 }}>{court.nombre}</Text>
            <Text style={{ fontFamily: Fonts.sans, color: Palette.textSecondary, fontSize: 12 }}>{courtScheduleSummary(entry)}</Text>
          </View>
          {entry.juega ? <MaterialIcons name={expanded ? "expand-less" : "expand-more"} size={22} color={Palette.textSecondary} /> : null}
        </TouchableOpacity>
        <Switch accessibilityLabel={`Juega en ${court.nombre}`} value={entry.juega} onValueChange={(juega) => { onChange({ juega }); if (juega) onExpandedChange(true) }} trackColor={{ false: Palette.dark60, true: Palette.cyan }} thumbColor={Palette.white} />
      </View>
      {entry.juega && expanded ? (
        <>
          {copyOptions.length ? <SelectField label="Copiar horario de otra cancha" current="" options={copyOptions} onSelect={onCopy} hint="Copia días y rangos. Puedes ajustarlos después." /> : null}
          <DivisionDaysPicker value={entry.diasPartido} onChange={(diasPartido) => onChange({ diasPartido })} />
          <TimeRangePicker value={entry.horarioPartido} onChange={(horarioPartido) => onChange({ horarioPartido })} matchDuration={duration || undefined} breakDuration={pause || 0} />
        </>
      ) : null}
      <FormFieldError message={error} />
    </View>
  )
}
