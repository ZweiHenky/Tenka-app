import { View, Text, TextInput, TouchableOpacity, Switch } from "react-native"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"
import { SelectField } from "@/shared/components/SelectField"
import { prizeFieldErrors, type PrizeFormEntry } from "@/features/division/utils/division-form"
import FormSection from "@/shared/components/FormSection"
import FormFieldError from "@/shared/components/FormFieldError"
import type { FormErrorNavigation } from "@/shared/hooks/useFormErrorNavigation"

interface Props {
  value: PrizeFormEntry[]
  onChange: (value: PrizeFormEntry[]) => void
  disabled?: boolean
  showErrors?: boolean
  errorNavigation?: Pick<FormErrorNavigation, "field" | "bindInput">
}

export default function DivisionPrizesEditor({ value, onChange, disabled, showErrors, errorNavigation }: Props) {
  const Palette = usePalette()
  const positions = value.filter((prize) => prize.tipo === "POSICION").sort((a, b) => a.posicion - b.posicion)
  const scorer = value.find((prize) => prize.tipo === "GOLEADOR")
  const nextPlace = [1, 2, 3].find((place) => !positions.some((prize) => prize.posicion === place))
  const inputStyle = { backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, borderWidth: 1, borderColor: Palette.border, padding: Pad.md, fontSize: 15, color: Palette.text }
  const update = (index: number, patch: Partial<PrizeFormEntry>) => onChange(value.map((prize, i) => i === index ? { ...prize, ...patch } : prize))
  const renderPrize = (prize: PrizeFormEntry) => {
    const index = value.indexOf(prize)
    const errors = showErrors ? prizeFieldErrors(prize) : {}
    const key = `premio:${prize.tipo}:${prize.posicion}`
    return (
        <View key={`${prize.tipo}:${prize.posicion}`} style={{ gap: Gap.sm, padding: Pad.md, borderWidth: 1, borderColor: Palette.border, borderRadius: Radius.md }}>
           {prize.tipo === "POSICION" ? (
            <View {...errorNavigation?.field(`${key}:posicion`)}>
             <SelectField label="Lugar" error={errors.posicion} current={String(prize.posicion)} readOnly={disabled} options={[1, 2, 3].filter((place) => place === prize.posicion || !positions.some((p) => p.posicion === place)).map((place) => ({ id: String(place), nombre: `${place}.º lugar` }))} onSelect={(place) => update(index, { posicion: Number(place) })} />
            </View>
          ) : <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold }}>Premio de goleador</Text>}
           <View {...errorNavigation?.field(`${key}:titulo`)} style={{ gap: Gap.micro }}>
           <Text style={{ color: Palette.textSecondary }}>Título *</Text>
           <TextInput ref={errorNavigation?.bindInput(`${key}:titulo`)} accessibilityLabel="Título del premio" editable={!disabled} value={prize.titulo} onChangeText={(titulo) => update(index, { titulo })} maxLength={120} placeholder="Ej: Trofeo y uniformes" placeholderTextColor={Palette.textMuted} style={inputStyle} />
           <FormFieldError message={errors.titulo} />
           </View>
           <View {...errorNavigation?.field(`${key}:monto`)} style={{ gap: Gap.micro }}>
          <Text style={{ color: Palette.textSecondary }}>Monto ($, opcional)</Text>
           <TextInput ref={errorNavigation?.bindInput(`${key}:monto`)} accessibilityLabel="Monto del premio" editable={!disabled} value={prize.monto} onChangeText={(monto) => update(index, { monto })} keyboardType="decimal-pad" placeholder="Ej: 1500" placeholderTextColor={Palette.textMuted} style={inputStyle} />
           <FormFieldError message={errors.monto} />
           </View>
           <View {...errorNavigation?.field(`${key}:descripcion`)} style={{ gap: Gap.micro }}>
          <Text style={{ color: Palette.textSecondary }}>Descripción (opcional)</Text>
           <TextInput ref={errorNavigation?.bindInput(`${key}:descripcion`)} accessibilityLabel="Descripción del premio" editable={!disabled} value={prize.descripcion} onChangeText={(descripcion) => update(index, { descripcion })} maxLength={1000} multiline placeholder="Detalles del premio" placeholderTextColor={Palette.textMuted} style={inputStyle} />
           <FormFieldError message={errors.descripcion} />
           </View>
           <TouchableOpacity disabled={disabled} accessibilityRole="button" onPress={() => onChange(value.filter((_, i) => i !== index))} style={{ minHeight: 48, justifyContent: "center", paddingVertical: Pad.sm }}>
            <Text style={{ color: Palette.danger, fontFamily: Fonts.medium }}>Quitar premio</Text>
          </TouchableOpacity>
        </View>
    )
  }
  return (
    <View style={{ gap: Gap.lg }}>
      <FormSection title="Premios por lugar" hint="Opcional · Hasta 3 premios, uno por cada lugar.">
        {positions.map(renderPrize)}
        {nextPlace !== undefined ? <TouchableOpacity disabled={disabled} accessibilityRole="button" onPress={() => onChange([...positions, { tipo: "POSICION", posicion: nextPlace, titulo: "", monto: "", descripcion: "" }, ...(scorer ? [scorer] : [])])} style={{ minHeight: 48, justifyContent: "center", paddingVertical: Pad.sm }}>
          <Text style={{ color: Palette.cyan, fontFamily: Fonts.medium }}>+ Agregar premio por lugar</Text>
        </TouchableOpacity> : null}
      </FormSection>
      <View key="scorer-prize" style={{ gap: Gap.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Gap.sm }}>
          <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 18, flex: 1 }}>Premio de goleador · Opcional</Text>
          <Switch accessibilityLabel="Premio de goleador" disabled={disabled} value={!!scorer} onValueChange={(enabled) => onChange(enabled ? [...positions, { tipo: "GOLEADOR", posicion: 0, titulo: "Campeón de goleo", monto: "", descripcion: "" }] : positions)} trackColor={{ true: Palette.cyan }} />
        </View>
        {scorer ? renderPrize(scorer) : null}
      </View>
    </View>
  )
}
