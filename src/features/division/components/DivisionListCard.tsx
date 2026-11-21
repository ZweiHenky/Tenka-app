import type { RefObject } from "react"
import { View, Text, TouchableOpacity } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { Radius, Pad, Gap, usePalette, Fonts } from "@/constants/theme"

interface DivisionItem {
  id: string
  nombre: string
  categoriaId: string
}

interface CategoriaItem {
  id: string
  nombre: string
}

interface Props {
  divisions: DivisionItem[]
  divisionLimit?: number | null
  categorias: CategoriaItem[]
  onNavigate: (id: string) => void
  onEdit: (division: DivisionItem) => void
  onDelete: (id: string, nombre: string) => void
  onAdd: () => void
  addButtonRef?: RefObject<any>
  firstDivisionRef?: RefObject<any>
  onAddButtonLayout?: () => void
  onFirstDivisionLayout?: () => void
}

export default function DivisionListCard({ divisions, divisionLimit, categorias, onNavigate, onEdit, onDelete, onAdd, addButtonRef, firstDivisionRef, onAddButtonLayout, onFirstDivisionLayout }: Props) {
  const Palette = usePalette()
  return (
    <View style={{ gap: Gap.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: Pad.sm, borderBottomWidth: 1, borderBottomColor: Palette.border }}>
        <Text style={{ flex: 1, flexShrink: 1, marginRight: Gap.sm, fontSize: 15, fontFamily: Fonts.semiBold, color: Palette.text }}>
          Divisiones {divisions.length}{divisionLimit === undefined ? "" : `/${divisionLimit === null ? "Ilimitado" : divisionLimit}`}
        </Text>
        <TouchableOpacity ref={addButtonRef} onLayout={onAddButtonLayout} onPress={onAdd} accessibilityRole="button" accessibilityLabel="Nueva división" style={{ height: 36, paddingHorizontal: Pad.md, borderRadius: Radius.md, backgroundColor: Palette.cyan, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Gap.micro }}>
          <MaterialIcons name="add" size={16} color={Palette.onAccent} />
          <Text style={{ color: Palette.onAccent, fontSize: 12, fontFamily: Fonts.semiBold }}>Nueva división</Text>
        </TouchableOpacity>
      </View>
      {divisions.length === 0 ? (
        <View style={{ alignItems: "center", paddingVertical: Pad.lg, gap: Gap.sm }}>
          <MaterialIcons name="sports-soccer" size={48} color={Palette.textMuted} />
          <Text style={{ color: Palette.textMuted, fontSize: 14, fontFamily: Fonts.sans, textAlign: "center" }}>Esta liga no tiene divisiones</Text>
          <TouchableOpacity onPress={onAdd} style={{ backgroundColor: Palette.cyan, borderRadius: Radius.md, paddingHorizontal: Pad.base, paddingVertical: Pad.sm }}>
            <Text style={{ color: Palette.onAccent, fontSize: 13, fontFamily: Fonts.semiBold }}>Crear primera división</Text>
          </TouchableOpacity>
        </View>
      ) : (
        divisions.map((d, index) => {
          const categoriaNombre = categorias.find((categoria) => categoria.id === d.categoriaId)?.nombre ?? "Categoría"
          return (
          <TouchableOpacity ref={index === 0 ? firstDivisionRef : undefined} onLayout={index === 0 ? onFirstDivisionLayout : undefined} key={d.id} activeOpacity={0.7} onPress={() => onNavigate(d.id)} style={{ flexDirection: "row", alignItems: "center", backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, padding: Pad.sm, gap: Gap.sm }}>
            <View style={{ flex: 1, paddingLeft: Pad.sm }}>
              <Text style={{ fontSize: 15, fontFamily: Fonts.bold, color: Palette.text }} numberOfLines={1}>
                {d.nombre}
                <Text style={{ color: Palette.cyan, fontSize: 16, fontFamily: Fonts.medium }}>  ·  </Text>
                <Text style={{ color: Palette.cyan, fontSize: 11, fontFamily: Fonts.semiBold }}>{categoriaNombre}</Text>
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: Gap.sm }}>
              <TouchableOpacity onPress={() => onEdit(d)} style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: Palette.surface, alignItems: "center", justifyContent: "center" }}>
                <MaterialIcons name="edit" size={16} color={Palette.cyan} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => onDelete(d.id, d.nombre)} style={{ padding: 4 }}>
                <MaterialIcons name="delete" size={20} color={Palette.danger} />
              </TouchableOpacity>
            </View>
            <MaterialIcons name="chevron-right" size={20} color={Palette.textMuted} />
          </TouchableOpacity>
          )
        })
      )}
    </View>
  )
}
