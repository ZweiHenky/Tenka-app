import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native"
import { useQuery } from "@tanstack/react-query"
import { MaterialIcons } from "@expo/vector-icons"
import { api } from "@/infrastructure/api/client"
import type { DivisionPrize } from "@/domain/interfaces/league"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"

export default function DivisionPrizes({ divisionId, enabled = true, singleCard = false }: { divisionId: string; enabled?: boolean; singleCard?: boolean }) {
  const Palette = usePalette()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["division-prizes", divisionId],
    queryFn: () => api.get<{ data: DivisionPrize[] }>(`/api/premios/division/${divisionId}`).then((response) => response.data.data),
    enabled: enabled && !!divisionId,
  })
  if (!enabled) return null
  if (isLoading) return <ActivityIndicator color={Palette.cyan} accessibilityLabel="Cargando premios" />
  if (error) return <TouchableOpacity onPress={() => refetch()}><Text style={{ color: Palette.danger }}>No se pudieron cargar los premios. Reintentar</Text></TouchableOpacity>
  if (singleCard) {
    const prizes = [...(data ?? [])].sort((a, b) => Number(a.tipo === "GOLEADOR") - Number(b.tipo === "GOLEADOR") || a.posicion - b.posicion)
    return (
      <View style={{ backgroundColor: Palette.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.border, overflow: "hidden" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, padding: Pad.base, backgroundColor: Palette.cyan10 }}>
          <View style={{ width: 40, height: 40, borderRadius: Radius.md, backgroundColor: Palette.cyan20, alignItems: "center", justifyContent: "center" }}>
            <MaterialIcons name="redeem" size={23} color={Palette.cyan} />
          </View>
          <View style={{ flex: 1, gap: Gap.micro }}>
            <Text accessibilityRole="header" style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 16 }}>Premios</Text>
            <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 12 }}>Reconocimientos de la división</Text>
          </View>
        </View>
        <View style={{ padding: Pad.base, gap: Gap.base }}>
          {prizes.length ? prizes.map((prize, index) => {
            const scorer = prize.tipo === "GOLEADOR"
            const accent = scorer ? Palette.cyan : prize.posicion === 1 ? Palette.warning : Palette.textSecondary
            const accentBackground = scorer ? Palette.cyan10 : prize.posicion === 1 ? Palette.warning10 : Palette.surfaceLight
            return (
              <View key={prize.id} style={{ gap: Gap.sm, ...(index > 0 ? { borderTopWidth: 1, borderTopColor: Palette.border, paddingTop: Pad.base } : {}) }}>
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Gap.md }}>
                  <View style={{ width: 42, height: 42, borderRadius: Radius.md, backgroundColor: accentBackground, alignItems: "center", justifyContent: "center" }}>
                    {scorer ? <MaterialIcons name="sports-soccer" size={23} color={accent} /> : <Text style={{ color: accent, fontFamily: Fonts.displayBold, fontSize: 19 }}>{prize.posicion}.º</Text>}
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: Gap.micro }}>
                    <Text style={{ color: accent, fontFamily: Fonts.medium, fontSize: 11 }}>{scorer ? "PREMIO DE GOLEADOR" : `${prize.posicion}.º LUGAR`}</Text>
                    <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 15, lineHeight: 21 }}>{prize.titulo}</Text>
                  </View>
                </View>
                {prize.monto != null ? <View style={{ alignSelf: "flex-end", backgroundColor: accentBackground, borderRadius: Radius.md, paddingHorizontal: Pad.md, paddingVertical: Pad.sm, maxWidth: "100%" }}>
                  <Text style={{ color: Palette.text, fontFamily: Fonts.bold, fontSize: 18 }}>${Number(prize.monto).toLocaleString("es-MX", { maximumFractionDigits: 2 })}</Text>
                </View> : null}
                {prize.descripcion ? <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20 }}>{prize.descripcion}</Text> : null}
              </View>
            )
          }) : <View style={{ alignItems: "center", gap: Gap.sm, paddingVertical: Pad.md }}>
            <MaterialIcons name="redeem" size={28} color={Palette.textMuted} />
            <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13, textAlign: "center", lineHeight: 20 }}>Premios no disponibles por el momento</Text>
          </View>}
        </View>
      </View>
    )
  }
  if (!data?.length) return (
    <View style={{ padding: Pad.base, gap: Gap.md, borderWidth: 1, borderColor: Palette.border, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg }}>
      <Text style={{ color: Palette.cyan, fontFamily: Fonts.semiBold }}>Premios</Text>
      <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans }}>Premios no disponibles por el momento</Text>
    </View>
  )
  const groups = [
    { title: "Premios por lugar", prizes: data.filter((prize) => prize.tipo !== "GOLEADOR").sort((a, b) => a.posicion - b.posicion) },
    { title: "Premio de goleador", prizes: data.filter((prize) => prize.tipo === "GOLEADOR") },
  ].filter((group) => group.prizes.length > 0)
  return (
    <View style={{ gap: Gap.md }}>
      {groups.map((group) => <View key={group.title} style={{ gap: Gap.md, padding: Pad.base, borderWidth: 1, borderColor: Palette.border, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg }}>
        <Text style={{ color: Palette.cyan, fontFamily: Fonts.semiBold }}>{group.title}</Text>
        {group.prizes.map((prize) => <View key={prize.id} style={{ gap: Gap.micro }}>
          {prize.tipo !== "GOLEADOR" ? <Text style={{ color: Palette.textMuted, fontFamily: Fonts.medium }}>{prize.posicion}.º lugar</Text> : null}
          <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold }}>{prize.titulo}</Text>
          {prize.monto != null ? <Text style={{ color: Palette.text, fontFamily: Fonts.sans }}>${Number(prize.monto).toLocaleString("es-MX", { maximumFractionDigits: 2 })}</Text> : null}
          {prize.descripcion ? <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans }}>{prize.descripcion}</Text> : null}
        </View>)}
      </View>)}
    </View>
  )
}
