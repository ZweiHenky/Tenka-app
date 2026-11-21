import { useMemo, useState } from "react"
import { View, Text, TouchableOpacity, Image, Linking, StyleSheet } from "react-native"
import { router } from "expo-router"
import { LinearGradient } from "expo-linear-gradient"
import { MaterialIcons } from "@expo/vector-icons"
import { Radius, Pad, Gap, usePalette, Fonts, type ThemePalette } from "@/constants/theme"
import LogoImage from "@/shared/components/LogoImage"
import AppBottomSheetModal from "@/shared/components/AppBottomSheetModal"
import type { PublicLeagueListDto } from "@/features/league/api/leagues"
import { useLigaFavoritaStore } from "@/stores/ligaFavoritaStore"
import { formatDiasCortos } from "@/features/division/utils/divisionDays"
import { divisionLabel } from "@/features/division/utils/division-label"
import { formatDistance } from "@/features/league/utils/format-distance"
import { useNavGuard } from "@/shared/hooks/useNavGuard"
import { googleMapsUrl } from "@/shared/utils/maps-url"

interface Props {
  league: PublicLeagueListDto
  ubicacionTexto?: string
}

export default function PublicLeagueCard({ league, ubicacionTexto }: Props) {
  const Palette = usePalette()
  const styles = useMemo(() => createStyles(Palette), [Palette])
  const guard = useNavGuard()
  const [selectedDivision, setSelectedDivision] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [cardPressed, setCardPressed] = useState(false)
  const toggleFav = useLigaFavoritaStore((s) => s.toggle)
  const esFav = useLigaFavoritaStore((s) => s.esFavorito(league.id))
  const distanceText = formatDistance(league.distanceKm)
  const address = ubicacionTexto ?? league.ubicacion?.nombreCompleto
  const divisions = league.divisiones ?? []
  const current = divisions.find((division) => division.id === selectedDivision) ?? divisions[0]
  const hasMultipleDivisions = divisions.length > 1
  const courts = current?.canchaHorarios ?? []
  // Never present the union of multiple courts as one actual playing schedule.
  const schedule = courts.length === 1 ? courts[0] : courts.length === 0 ? current : null
  const scheduleText = schedule
    ? [schedule.diasPartido ? formatDiasCortos(schedule.diasPartido) : null, schedule.horarioPartido].filter(Boolean).join(" · ")
    : null

  const openLeague = () => guard(() => router.push({
    pathname: "/(public)/liga/[id]",
    params: { id: league.id, ...(current ? { divisionId: current.id } : {}) },
  }))

  return (
    <View style={[styles.card, cardPressed && styles.cardPressed]}>
      <View style={styles.cover}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Ver ${league.nombre}`} activeOpacity={0.85} onPress={openLeague}
          onPressIn={() => setCardPressed(true)} onPressOut={() => setCardPressed(false)}>
          <Image source={league.cancha ? { uri: league.cancha } : require("@/assets/ejemplos/cancha.png")} style={styles.image} resizeMode="cover" />
          <LinearGradient colors={["rgba(0,0,0,0.05)", "rgba(0,0,0,0.85)"]} style={StyleSheet.absoluteFill} />
          <View style={styles.identity}>
            <LogoImage uri={league.logo} size={40} ring={Palette.cyan} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={2} style={styles.title}>{league.nombre}</Text>
              <Text style={styles.coverCaption}>{divisions.length} {divisions.length === 1 ? "división" : "divisiones"}</Text>
            </View>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={esFav ? `Quitar ${league.nombre} de favoritas` : `Guardar ${league.nombre} en favoritas`}
          accessibilityState={{ selected: esFav }}
          onPress={() => toggleFav({ id: league.id, nombre: league.nombre, cancha: league.cancha, logo: league.logo })}
          style={styles.favorite}
        >
          <MaterialIcons name={esFav ? "star" : "star-outline"} size={22} color={esFav ? Palette.warning : Palette.white} />
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        {address || distanceText ? (
          <View style={styles.row}>
            <MaterialIcons name="location-on" size={16} color={Palette.textMuted} />
            <Text numberOfLines={1} style={styles.address}>{address ?? "Ubicación de la liga"}</Text>
            {distanceText ? <Text style={styles.distance}>a {distanceText}</Text> : null}
          </View>
        ) : null}

        {current ? (
          <>
            {hasMultipleDivisions ? (
              <TouchableOpacity
                accessibilityRole="button" accessibilityLabel={`Cambiar división. Actual: ${divisionLabel(current)}`}
                onPress={() => setPickerOpen(true)} style={styles.divisionSelector}
              >
                <Text numberOfLines={1} style={styles.divisionName}>{divisionLabel(current)}</Text>
                <Text style={styles.moreDivisions}>+{divisions.length - 1}</Text>
                <MaterialIcons name="expand-more" size={20} color={Palette.cyan} />
              </TouchableOpacity>
            ) : (
              <Text numberOfLines={2} style={styles.divisionName}>{divisionLabel(current)}</Text>
            )}

            <View style={styles.chips}>
              {current.tipo ? <Text style={styles.chip}>{current.tipo.nombre}</Text> : null}
              {current.estadoLiga ? <Text style={[styles.chip, styles.statusChip]}>{current.estadoLiga.nombre}</Text> : null}
              <Text style={styles.chip}>Hasta {current.maxEquipos} equipos</Text>
            </View>

            <View style={styles.row}>
              <MaterialIcons name="calendar-today" size={16} color={Palette.cyan} />
              <Text numberOfLines={2} style={styles.detail}>
                {scheduleText || (courts.length > 1 ? `${courts.length} canchas · consulta los horarios en la liga` : "Horario por confirmar")}
              </Text>
            </View>
            <View style={styles.row}>
              <MaterialIcons name="sports" size={16} color={Palette.textMuted} />
              <Text style={styles.secondary}>Arbitraje</Text>
              <Text style={styles.fee}>${current.arbitraje}</Text>
            </View>
          </>
        ) : <Text style={styles.secondary}>Sin divisiones publicadas</Text>}

        <View style={styles.actions}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Ver liga ${league.nombre}`} onPress={openLeague} style={styles.primaryAction}
            onPressIn={() => setCardPressed(true)} onPressOut={() => setCardPressed(false)}>
            <Text style={styles.primaryActionText}>Ver liga</Text>
            <MaterialIcons name="arrow-forward" size={17} color={Palette.onAccent} />
          </TouchableOpacity>
          {address ? (
            <TouchableOpacity
              accessibilityRole="link" accessibilityLabel={`Cómo llegar a ${league.nombre}`}
              onPress={() => Linking.openURL(googleMapsUrl(league.ubicacion, address))} style={styles.mapsAction}
            >
              <MaterialIcons name="directions" size={18} color={Palette.cyan} />
              <Text style={styles.mapsActionText}>Cómo llegar</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {hasMultipleDivisions ? (
        <AppBottomSheetModal visible={pickerOpen} onClose={() => setPickerOpen(false)} title="Elige una división">
          <Text style={styles.secondary}>{league.nombre}</Text>
          {divisions.map((division) => {
            const selected = current?.id === division.id
            return (
              <TouchableOpacity key={division.id} accessibilityRole="radio" accessibilityState={{ checked: selected }}
                onPress={() => { setSelectedDivision(division.id); setPickerOpen(false) }}
                style={[styles.divisionOption, selected && styles.selectedOption]}>
                <View style={{ flex: 1, gap: Gap.micro }}>
                  <Text style={styles.divisionName}>{divisionLabel(division)}</Text>
                  {division.tipo ? <Text style={styles.secondary}>{division.tipo.nombre}</Text> : null}
                </View>
                <MaterialIcons name={selected ? "radio-button-checked" : "radio-button-unchecked"} size={22} color={selected ? Palette.cyan : Palette.textMuted} />
              </TouchableOpacity>
            )
          })}
        </AppBottomSheetModal>
      ) : null}
    </View>
  )
}

const createStyles = (Palette: ThemePalette) => StyleSheet.create({
  card: { backgroundColor: Palette.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.cardBorder },
  cardPressed: { borderColor: Palette.cyan },
  cover: { borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg, overflow: "hidden" },
  image: { width: "100%", height: 124 },
  identity: { position: "absolute", bottom: Pad.md, left: Pad.base, right: 60, flexDirection: "row", alignItems: "center", gap: Gap.md },
  title: { color: Palette.onImage, fontSize: 18, fontFamily: Fonts.displayBold },
  coverCaption: { color: Palette.imageMuted, fontSize: 11, fontFamily: Fonts.medium, marginTop: 3 },
  favorite: { position: "absolute", top: Pad.sm, right: Pad.sm, width: 44, height: 44, borderRadius: Radius.full, backgroundColor: Palette.imageBadge, alignItems: "center", justifyContent: "center" },
  body: { padding: Pad.base, gap: Gap.md },
  row: { flexDirection: "row", alignItems: "center", gap: Gap.sm },
  address: { flex: 1, color: Palette.textMuted, fontSize: 12, fontFamily: Fonts.sans },
  distance: { color: Palette.success, fontSize: 12, fontFamily: Fonts.semiBold },
  divisionSelector: { flexDirection: "row", alignItems: "center", gap: Gap.sm, minHeight: 44, paddingHorizontal: Pad.md, borderRadius: Radius.md, backgroundColor: Palette.surfaceLight, borderWidth: 1, borderColor: Palette.border },
  divisionName: { flexShrink: 1, color: Palette.text, fontSize: 14, fontFamily: Fonts.semiBold },
  moreDivisions: { marginLeft: "auto", color: Palette.cyan, fontSize: 12, fontFamily: Fonts.semiBold },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Gap.sm },
  chip: { overflow: "hidden", borderRadius: Radius.sm, paddingHorizontal: Pad.sm, paddingVertical: 4, backgroundColor: Palette.surfaceLight, color: Palette.textSecondary, fontSize: 11, fontFamily: Fonts.medium },
  statusChip: { backgroundColor: Palette.cyan10, color: Palette.cyan },
  detail: { flex: 1, color: Palette.text, fontSize: 13, fontFamily: Fonts.medium },
  secondary: { color: Palette.textMuted, fontSize: 12, fontFamily: Fonts.sans },
  fee: { color: Palette.text, fontSize: 13, fontFamily: Fonts.semiBold },
  actions: { flexDirection: "row", alignItems: "center", gap: Gap.sm, paddingTop: Pad.md, borderTopWidth: 1, borderTopColor: Palette.border },
  primaryAction: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Gap.sm, backgroundColor: Palette.cyan, borderRadius: Radius.md, paddingHorizontal: Pad.md },
  primaryActionText: { color: Palette.onAccent, fontSize: 13, fontFamily: Fonts.semiBold },
  mapsAction: { flex: 1, minHeight: 44, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: Gap.sm },
  mapsActionText: { flexShrink: 1, color: Palette.cyan, fontSize: 13, fontFamily: Fonts.semiBold },
  divisionOption: { flexDirection: "row", alignItems: "center", gap: Gap.md, padding: Pad.base, minHeight: 64, borderRadius: Radius.md, borderWidth: 1, borderColor: Palette.border, backgroundColor: Palette.surface },
  selectedOption: { borderColor: Palette.cyan, backgroundColor: Palette.cyan10 },
})
