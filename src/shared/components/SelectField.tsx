import { useState } from "react"
import { View, Text, TouchableOpacity } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Radius, Pad, Gap, usePalette } from "@/constants/theme"
import { formControlStyle, FormType } from "@/constants/forms"
import AppBottomSheetModal from "./AppBottomSheetModal"
import FormFieldError from "./FormFieldError"

interface Option {
  id: string
  nombre: string
  disabled?: boolean
  description?: string
}

interface SelectFieldProps {
  label: string
  current: string
  options: Option[]
  onSelect: (value: string) => void
  /** Muestra el valor sin permitir cambiarlo. `hint` explica por qué. */
  readOnly?: boolean
  hint?: string
  error?: string
}

export function SelectField({ label, current, options, onSelect, readOnly, hint, error }: SelectFieldProps) {
  const Palette = usePalette()
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.id === current)

  return (
    <View collapsable={false}>
      <Text style={{ ...FormType.label, color: Palette.textSecondary, marginBottom: Gap.sm }}>{label}</Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.nombre ?? "Sin seleccionar"}`}
        accessibilityHint={readOnly ? hint : "Abre las opciones disponibles"}
        onPress={() => setOpen(true)}
        disabled={readOnly}
        accessibilityState={{ disabled: !!readOnly }}
        style={{ ...formControlStyle(Palette, { error: !!error, active: open }), paddingVertical: Pad.md, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: Gap.sm }}
      >
        <View collapsable={false} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
          <Text style={{ ...FormType.input, flex: 1, color: readOnly ? Palette.textSecondary : selected ? Palette.text : Palette.textMuted }}>
            {selected?.nombre ?? "Seleccionar..."}
          </Text>
          <MaterialIcons name={readOnly ? "lock-outline" : "arrow-drop-down"} size={20} color={readOnly ? Palette.textMuted : Palette.cyan} />
        </View>
      </TouchableOpacity>
      <FormFieldError message={error} />
      {hint ? (
        <Text style={{ ...FormType.caption, color: Palette.textMuted, marginTop: Gap.sm }}>{hint}</Text>
      ) : null}

      <AppBottomSheetModal visible={open} onClose={() => setOpen(false)} title={label} snapPoints={["60%"]} stackBehavior="push">
        {/* Sin lista virtualizada: estos selects son catálogos de 2 a 15 opciones. La lista
            obligaba a acotarle la altura para darle viewport, y ese tope era justamente lo que
            dejaba categorías fuera de alcance. Acá scrollea la hoja. */}
        <View>
          {options.map((item, index) => {
            const active = item.id === current
            return (
              <View key={item.id} collapsable={false}>
                {index > 0 ? <View style={{ height: 1, backgroundColor: Palette.border }} /> : null}
                <TouchableOpacity
                  disabled={item.disabled}
                  onPress={() => { onSelect(item.id); setOpen(false) }}
                  style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: Pad.md, paddingHorizontal: Pad.base, borderRadius: Radius.md, backgroundColor: active ? Palette.cyan10 : "transparent" }}
                >
                  <View collapsable={false} style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 16, fontWeight: active ? "700" : "400", color: item.disabled ? Palette.textMuted : active ? Palette.cyan : Palette.text }}>{item.nombre}</Text>
                    {item.description ? <Text style={{ fontSize: 12, color: Palette.textMuted }}>{item.description}</Text> : null}
                  </View>
                  {active ? <MaterialIcons name="check" size={20} color={item.disabled ? Palette.textMuted : Palette.cyan} /> : null}
                </TouchableOpacity>
              </View>
            )
          })}
        </View>
      </AppBottomSheetModal>
    </View>
  )
}
