import { useState } from "react"
import { View, Text, TouchableOpacity } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Radius, Pad, Gap, usePalette } from "@/constants/theme"
import { formControlStyle, FormType } from "@/constants/forms"
import { BottomSheetScrollView } from "@gorhom/bottom-sheet"
import AppBottomSheetModal from "./AppBottomSheetModal"

interface Props {
  value: string
  onChange: (val: string) => void
}

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
const YEARS = Array.from({ length: 11 }, (_, i) => new Date().getFullYear() + i)

export function DatePicker({ value, onChange }: Props) {
  const Palette = usePalette()
  const [open, setOpen] = useState(false)
  const [tempDay, setTempDay] = useState(1)
  const [tempMonth, setTempMonth] = useState(0)
  const [tempYear, setTempYear] = useState(new Date().getFullYear())

  const parts = value ? value.split("-") : []
  const label = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : "Seleccionar fecha"

  const openPicker = () => {
    if (parts.length === 3) {
      setTempYear(Number(parts[0]))
      setTempMonth(Number(parts[1]) - 1)
      setTempDay(Number(parts[2]))
    } else {
      const now = new Date()
      setTempDay(now.getDate())
      setTempMonth(now.getMonth())
      setTempYear(now.getFullYear())
    }
    setOpen(true)
  }

  const confirm = () => {
    const m = String(tempMonth + 1).padStart(2, "0")
    const d = String(tempDay).padStart(2, "0")
    onChange(`${tempYear}-${m}-${d}`)
    setOpen(false)
  }

  return (
    <>
      <TouchableOpacity
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel={`Fecha: ${label}`}
        style={{ ...formControlStyle(Palette, { active: open }), flexDirection: "row", alignItems: "center", paddingVertical: Pad.md, gap: Gap.sm }}
      >
        <MaterialIcons name="calendar-today" size={20} color={Palette.cyan} />
        <Text style={{ ...FormType.input, flex: 1, color: value ? Palette.text : Palette.textMuted }}>{label}</Text>
        <MaterialIcons name="edit" size={18} color={Palette.textSecondary} />
      </TouchableOpacity>

      {/* scrollable={false}: las tres columnas llevan su propio scroll y anidarlas dentro del
          BottomSheetScrollView de la hoja haría que se peleen el gesto. */}
      <AppBottomSheetModal visible={open} onClose={() => setOpen(false)} title="Seleccionar fecha" snapPoints={["55%"]} scrollable={false}>

            <View style={{ flexDirection: "row", gap: Gap.sm }}>
              <View style={{ flex: 1, gap: Gap.sm }}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: Palette.textSecondary, textAlign: "center" }}>Día</Text>
                <BottomSheetScrollView style={{ maxHeight: 180 }}>
                  {DAYS.map((d) => (
                    <TouchableOpacity
                      key={d}
                      onPress={() => setTempDay(d)}
                      style={{ paddingVertical: Pad.sm, paddingHorizontal: Pad.md, borderRadius: Radius.md, backgroundColor: tempDay === d ? Palette.cyan : "transparent" }}
                    >
                      <Text style={{ fontSize: 14, fontWeight: "600", color: tempDay === d ? Palette.onAccent : Palette.text, textAlign: "center" }}>{d}</Text>
                    </TouchableOpacity>
                  ))}
                </BottomSheetScrollView>
              </View>

              <View style={{ flex: 1, gap: Gap.sm }}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: Palette.textSecondary, textAlign: "center" }}>Mes</Text>
                <BottomSheetScrollView style={{ maxHeight: 180 }}>
                  {MONTHS.map((m, i) => (
                    <TouchableOpacity
                      key={m}
                      onPress={() => setTempMonth(i)}
                      style={{ paddingVertical: Pad.sm, paddingHorizontal: Pad.md, borderRadius: Radius.md, backgroundColor: tempMonth === i ? Palette.cyan : "transparent" }}
                    >
                      <Text style={{ fontSize: 14, fontWeight: "600", color: tempMonth === i ? Palette.onAccent : Palette.text, textAlign: "center" }}>{m}</Text>
                    </TouchableOpacity>
                  ))}
                </BottomSheetScrollView>
              </View>

              <View style={{ flex: 1, gap: Gap.sm }}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: Palette.textSecondary, textAlign: "center" }}>Año</Text>
                <BottomSheetScrollView style={{ maxHeight: 180 }}>
                  {YEARS.map((y) => (
                    <TouchableOpacity
                      key={y}
                      onPress={() => setTempYear(y)}
                      style={{ paddingVertical: Pad.sm, paddingHorizontal: Pad.md, borderRadius: Radius.md, backgroundColor: tempYear === y ? Palette.cyan : "transparent" }}
                    >
                      <Text style={{ fontSize: 14, fontWeight: "600", color: tempYear === y ? Palette.onAccent : Palette.text, textAlign: "center" }}>{y}</Text>
                    </TouchableOpacity>
                  ))}
                </BottomSheetScrollView>
              </View>
            </View>

            <View style={{ flexDirection: "row", gap: Gap.sm }}>
              <TouchableOpacity onPress={() => setOpen(false)} style={{ flex: 1, paddingVertical: Pad.sm, borderRadius: Radius.md, backgroundColor: Palette.danger10, borderWidth: 1, borderColor: Palette.danger, alignItems: "center" }}>
                <Text style={{ fontSize: 15, fontWeight: "700", color: Palette.danger }}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirm} style={{ flex: 1, paddingVertical: Pad.sm, borderRadius: Radius.md, backgroundColor: Palette.cyan, alignItems: "center" }}>
                <Text style={{ fontSize: 15, fontWeight: "700", color: Palette.onAccent }}>Confirmar</Text>
              </TouchableOpacity>
            </View>
      </AppBottomSheetModal>
    </>
  )
}

export function DateRangePicker({ startValue, endValue, onStartChange, onEndChange }: {
  startValue: string
  endValue: string
  onStartChange: (v: string) => void
  onEndChange: (v: string) => void
}) {
  const Palette = usePalette()
  return (
    <View style={{ gap: Gap.sm }}>
      <Text style={{ fontSize: 13, fontWeight: "600", color: Palette.textSecondary }}>Fecha de inicio y fin</Text>
      <View style={{ flexDirection: "row", gap: Gap.sm }}>
        <View style={{ flex: 1 }}>
          <DatePicker value={startValue} onChange={onStartChange} />
        </View>
        <View style={{ flex: 1 }}>
          <DatePicker value={endValue} onChange={onEndChange} />
        </View>
      </View>
    </View>
  )
}
