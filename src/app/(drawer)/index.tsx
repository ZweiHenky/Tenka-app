import { useState, useMemo, useCallback, useRef, useEffect } from "react"
import { View, Text, FlatList, TextInput, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, RefreshControl } from "react-native"
import { router, useIsFocused } from "expo-router"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTourGuide } from "@wrack/react-native-tour-guide"
import { tourConfig, tourYaCompletado } from "@/shared/utils/tour-config"
import { useNotificationPermission } from "@/features/notification/NotificationPermissionProvider"
import { useQueryClient } from "@tanstack/react-query"
import { Radius, Pad, Gap, usePalette, MaxContentWidth, Fonts } from "@/constants/theme"
import { MaterialIcons } from "@expo/vector-icons"
import AdBanner from "@/features/ads/AdBanner"
import { useLookups } from "@/features/league/hooks/useLookups"
import { useLigasInfinitas } from "@/features/league/hooks/useLigasInfinitas"
import { useDebounce } from "@/shared/hooks/useDebounce"
import PublicLeagueCard from "@/features/league/components/PublicLeagueCard"
import ErrorState from "@/shared/components/ErrorState"
import EmptyState from "@/shared/components/EmptyState"
import CustomHeader from "@/shared/components/CustomHeader"
import AppBottomSheetModal from "@/shared/components/AppBottomSheetModal"
import { useLigaFavoritaStore } from "@/stores/ligaFavoritaStore"
import LogoImage from "@/shared/components/LogoImage"
import { useNavGuard } from "@/shared/hooks/useNavGuard"
import type { PublicLeagueListDto } from "@/features/league/api/leagues"
import { useNearbyLocation } from "@/features/location/useNearbyLocation"
import NearbyLocationBar from "@/features/location/NearbyLocationBar"
import { authClient } from "@/infrastructure/auth/client"
import { env } from "@/infrastructure/config/env"

interface AccordionFilterSectionProps {
  title: string
  icon: keyof typeof MaterialIcons.glyphMap
  items: { id: string; nombre: string }[]
  selected: Set<string>
  onToggle: (id: string) => void
  isExpanded: boolean
  onToggleExpand: () => void
}

function AccordionFilterSection({ title, icon, items, selected, onToggle, isExpanded, onToggleExpand }: AccordionFilterSectionProps) {
  const Palette = usePalette()
  if (items.length === 0) return null
  const count = selected.size
  return (
    <View style={{ backgroundColor: Palette.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.border, overflow: "hidden" }}>
      <TouchableOpacity onPress={onToggleExpand} activeOpacity={0.7} style={{ flexDirection: "row", alignItems: "center", padding: Pad.base, gap: Gap.sm }}>
        <MaterialIcons name={icon} size={20} color={Palette.cyan} />
        <Text style={{ flex: 1, fontSize: 15, fontWeight: "600", color: Palette.text }}>{title}</Text>
        {count > 0 && (
          <View style={{ backgroundColor: Palette.cyan, borderRadius: Radius.full, minWidth: 22, height: 22, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: Palette.onAccent }}>{count}</Text>
          </View>
        )}
        <MaterialIcons name={isExpanded ? "expand-less" : "expand-more"} size={22} color={Palette.textMuted} />
      </TouchableOpacity>
      {isExpanded && (
        <View style={{ padding: Pad.base, paddingTop: 0, flexDirection: "row", flexWrap: "wrap", gap: Gap.sm }}>
          {items.map((item) => {
            const active = selected.has(item.id)
            return (
              <TouchableOpacity key={item.id} accessibilityRole="radio" accessibilityState={{ checked: active }} onPress={() => onToggle(item.id)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: Pad.md, paddingVertical: Pad.sm, borderRadius: Radius.full, backgroundColor: active ? Palette.cyan : Palette.surfaceLight, borderWidth: 1, borderColor: active ? Palette.cyan : Palette.border }}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: active ? Palette.onAccent : Palette.text }}>{item.nombre}</Text>
              </TouchableOpacity>
            )
          })}
        </View>
      )}
    </View>
  )
}

function toggleSingleFilter(set: Set<string>, item: string): Set<string> {
  return set.has(item) ? new Set() : new Set([item])
}

export default function Home() {
  const Palette = usePalette()
  const guard = useNavGuard()
  const { data: session } = authClient.useSession()
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebounce(search, 400)
  const [filterOpen, setFilterOpen] = useState(false)
  const [selectedCategoriaIds, setSelectedCategoriaIds] = useState<Set<string>>(new Set())
  const [selectedTipoIds, setSelectedTipoIds] = useState<Set<string>>(new Set())
  const [selectedEstadoIds, setSelectedEstadoIds] = useState<Set<string>>(new Set())

  const [refreshing, setRefreshing] = useState(false)
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(["categoria"]))

  const toggleSection = (key: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const searchRef = useRef<View>(null)
  const filterRef = useRef<View>(null)
  const firstCardRef = useRef<View>(null)
  const flatListRef = useRef<FlatList>(null)
  const scrollOffsetRef = useRef(0)
  const tourStartedRef = useRef(false)
  const adminCookieLoggedRef = useRef(false)
  const [firstCardReady, setFirstCardReady] = useState(false)

  const insets = useSafeAreaInsets()
  const isFocused = useIsFocused()
  const { startTour } = useTourGuide()
  const { blockHomeTour } = useNotificationPermission()
  const nearbyLocation = useNearbyLocation()
  const favoritos = useLigaFavoritaStore((s) => s.favoritos)

  useEffect(() => {
    if (adminCookieLoggedRef.current || !isFocused || !session) return
    const role = (session.user as typeof session.user & { rol?: string }).rol
    if (__DEV__ && env.APP_ENV === "local" && role === "ADMINISTRADOR") {
      console.info("[LOCAL ADMIN SESSION COOKIE]", authClient.getCookie())
      adminCookieLoggedRef.current = true
    }
  }, [isFocused, session])

  const filters = useMemo(() => ({
    search: debouncedSearch.trim() || undefined,
    categoriaId: selectedCategoriaIds.size === 1 ? [...selectedCategoriaIds][0] : undefined,
    tipoId: selectedTipoIds.size === 1 ? [...selectedTipoIds][0] : undefined,
    estadoLigaId: selectedEstadoIds.size === 1 ? [...selectedEstadoIds][0] : undefined,
    latitude: nearbyLocation.coordinates?.latitude,
    longitude: nearbyLocation.coordinates?.longitude,
  }), [debouncedSearch, selectedCategoriaIds, selectedTipoIds, selectedEstadoIds, nearbyLocation.coordinates])

  const qc = useQueryClient()
  const { data, isLoading, fetchNextPage, isFetchingNextPage, hasNextPage, error } = useLigasInfinitas(filters, isFocused)

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      if (nearbyLocation.coordinates) await nearbyLocation.refresh()
      await qc.resetQueries({ queryKey: ["ligas-infinitas"] })
    } finally {
      setRefreshing(false)
    }
  }, [nearbyLocation, qc])

  const ligas = useMemo(() => {
    const todas = data?.pages.flatMap((p) => p.rows) ?? []
    return todas
  }, [data])
  const needsUbicacionFallback = ligas.some((liga) => !liga.ubicacion?.nombreCompleto)
  const lookups = useLookups({
    ubicaciones: isFocused && needsUbicacionFallback,
    categorias: isFocused && filterOpen,
    tipos: isFocused && filterOpen,
    estadosLiga: isFocused && filterOpen,
  })
  const initialLoading = isLoading && !refreshing
  const loadingNextPage = isFetchingNextPage && !refreshing

  const hasAnyFilter = selectedCategoriaIds.size > 0 || selectedTipoIds.size > 0 || selectedEstadoIds.size > 0
  const activeFilters = [
    ...lookups.categorias.filter((item) => selectedCategoriaIds.has(item.id)).map((item) => ({ ...item, group: "categoria", label: "Categoría", remove: () => setSelectedCategoriaIds(new Set()) })),
    ...lookups.tipos.filter((item) => selectedTipoIds.has(item.id)).map((item) => ({ ...item, group: "tipo", label: "Tipo", remove: () => setSelectedTipoIds(new Set()) })),
    ...lookups.estadosLiga.filter((item) => selectedEstadoIds.has(item.id)).map((item) => ({ ...item, group: "estado", label: "Estado", remove: () => setSelectedEstadoIds(new Set()) })),
  ]
  const resultCount = data?.pages[0]?.total

  const clearAll = useCallback(() => {
    setSelectedCategoriaIds(new Set())
    setSelectedTipoIds(new Set())
    setSelectedEstadoIds(new Set())
  }, [])

  const renderItem = useCallback(({ item, index }: { item: PublicLeagueListDto; index: number }) => {
    const card = (
      <PublicLeagueCard
        league={item}
        ubicacionTexto={item.ubicacion?.nombreCompleto ?? lookups.ubicaciones.find((u) => u.id === item.ubicacionId)?.nombreCompleto}
      />
    )
    return (
      <View style={{ gap: Gap.lg }}>
        {index === 0 ? (
        <View ref={firstCardRef} onLayout={() => setFirstCardReady(true)}>
          {card}
        </View>
        ) : card}
        {index === Math.min(3, ligas.length) - 1 ? <AdBanner /> : null}
      </View>
    )
  }, [lookups, ligas.length])

  useEffect(() => {
    if (tourStartedRef.current) return
    if (blockHomeTour || !isFocused || ligas.length === 0 || !firstCardReady) return
    if (!searchRef.current || !filterRef.current || !firstCardRef.current) return

    let cancelled = false
    const initTour = async () => {
      const seen = await tourYaCompletado("home-discovery-v1")
      if (cancelled) return
      if (seen) {
        tourStartedRef.current = true
        return
      }

      const flatListScroller = { current: { scrollTo: ({ y, animated }: { y: number; animated?: boolean }) => { flatListRef.current?.scrollToOffset({ offset: y, animated }) } } }

      startTour(
        [
          {
            id: "home-search",
            targetRef: searchRef,
            title: "Busca una liga",
            description: "Escribe el nombre de una liga para encontrarla rápidamente.",
            spotlightPadding: 8,
            tooltipPosition: "bottom",
          },
          {
            id: "home-filter",
            targetRef: filterRef,
            title: "Filtra los resultados",
            description: "Filtra las ligas por categoría, tipo y estado.",
            spotlightPadding: 8,
            tooltipPosition: "bottom",
          },
          {
            id: "home-explore",
            targetRef: firstCardRef,
            title: "Explora una liga",
            description: "Toca una liga para consultar sus divisiones, horarios, resultados y estadísticas.",
            spotlightPadding: 8,
            tooltipPosition: "top",
          },
        ],
        tourConfig({
          palette: Palette,
          tourId: "home-discovery-v1",
          insets,
          scrollRef: flatListScroller,
          getCurrentScrollOffset: () => scrollOffsetRef.current,
        })
      )
      tourStartedRef.current = true
    }

    initTour()
    return () => { cancelled = true }
  }, [blockHomeTour, isFocused, ligas.length, firstCardReady, startTour, insets, Palette])

  return (
    <View style={{ flex: 1, backgroundColor: Palette.black }}>
      <CustomHeader title="TENKA" titleFontFamily={Fonts.brand} titleLetterSpacing={0.8} titleColor={Palette.cyan} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ flex: 1, maxWidth: MaxContentWidth, alignSelf: "center", width: "100%" }}>
      <View style={{ paddingHorizontal: Pad.base, paddingTop: Pad.md, paddingBottom: Pad.md, gap: Gap.sm, borderBottomWidth: 1, borderBottomColor: Palette.border }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Gap.md, paddingBottom: Pad.sm }}>
          <View style={{ flex: 1, gap: Gap.micro }}>
            <Text accessibilityRole="header" style={{ fontSize: 20, color: Palette.text, fontFamily: Fonts.display }}>
              {nearbyLocation.coordinates ? "Ligas cerca de ti" : "Explorar ligas"}
            </Text>
            <Text style={{ fontSize: 12, color: Palette.textMuted, fontFamily: Fonts.sans }}>
              {hasAnyFilter || debouncedSearch.trim() ? "Encuentra la liga que buscas" : "Divisiones, horarios y resultados"}
            </Text>
          </View>
          {resultCount !== undefined ? <Text accessibilityLiveRegion="polite" style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.medium }}>
            {resultCount} {resultCount === 1 ? "liga" : "ligas"}
          </Text> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
          <View ref={searchRef} style={{ flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", backgroundColor: Palette.surface, borderRadius: Radius.md, borderWidth: 1, borderColor: search ? Palette.borderActive : Palette.border, paddingHorizontal: Pad.md, gap: Gap.sm }}>
            <MaterialIcons name="search" size={21} color={Palette.cyan} />
            <TextInput accessibilityLabel="Buscar liga por nombre" placeholder="Buscar una liga…" placeholderTextColor={Palette.textMuted}
              value={search} onChangeText={setSearch} returnKeyType="search" style={{ flex: 1, paddingVertical: Pad.md, fontFamily: Fonts.sans, fontSize: 14, color: Palette.text }} />
            {search ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Borrar búsqueda" onPress={() => setSearch("")} style={{ minWidth: 36, minHeight: 44, alignItems: "center", justifyContent: "center" }}>
              <MaterialIcons name="close" size={18} color={Palette.textMuted} />
            </TouchableOpacity> : null}
          </View>
          <TouchableOpacity ref={filterRef} accessibilityRole="button" accessibilityLabel={`Filtros${hasAnyFilter ? `, ${activeFilters.length} activos` : ""}`}
            onPress={() => setFilterOpen(true)} style={{ minHeight: 48, paddingHorizontal: Pad.md, flexDirection: "row", gap: Gap.micro, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, borderWidth: 1, borderColor: hasAnyFilter ? Palette.cyan : Palette.border, backgroundColor: hasAnyFilter ? Palette.cyan10 : Palette.surface }}>
            <MaterialIcons name="tune" size={20} color={Palette.cyan} />
            <Text style={{ color: Palette.text, fontSize: 12, fontFamily: Fonts.semiBold }}>Filtros{hasAnyFilter ? ` · ${activeFilters.length}` : ""}</Text>
          </TouchableOpacity>
        </View>
        {hasAnyFilter ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: Gap.sm }}>
            {activeFilters.map((filter) => (
              <TouchableOpacity key={`${filter.group}-${filter.id}`} accessibilityRole="button" accessibilityLabel={`Quitar filtro ${filter.label}: ${filter.nombre}`}
                onPress={filter.remove} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: Gap.sm, paddingHorizontal: Pad.md, borderRadius: Radius.full, backgroundColor: Palette.cyan10 }}>
                <Text style={{ color: Palette.cyan, fontSize: 12, fontFamily: Fonts.medium }}>{filter.nombre}</Text>
                <MaterialIcons name="close" size={15} color={Palette.cyan} />
              </TouchableOpacity>
            ))}
            <TouchableOpacity accessibilityRole="button" onPress={clearAll} style={{ justifyContent: "center", minHeight: 44, paddingHorizontal: Pad.sm }}>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.medium }}>Limpiar</Text>
            </TouchableOpacity>
          </ScrollView>
        ) : null}
      </View>
      <FlatList
        ref={flatListRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: Pad.base, paddingTop: Gap.base, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={(e) => { scrollOffsetRef.current = e.nativeEvent.contentOffset.y }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        data={ligas}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        onEndReached={hasNextPage && !isFetchingNextPage && !refreshing ? () => fetchNextPage() : undefined}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={Palette.cyan}
            colors={[Palette.cyan]}
            progressBackgroundColor={Palette.dark}
          />
        }
        ItemSeparatorComponent={() => <View style={{ height: Gap.lg }} />}
        ListHeaderComponent={
          <View style={{ gap: Gap.md, marginBottom: Gap.md }}>
            <NearbyLocationBar
              status={nearbyLocation.status}
              label={nearbyLocation.label}
              onActivate={() => { void nearbyLocation.activate() }}
              onRefresh={() => { void nearbyLocation.refresh() }}
            />

            {favoritos.length > 0 ? (
              <View style={{ gap: Gap.sm, paddingVertical: Pad.sm }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
                  <MaterialIcons name="star" size={16} color={Palette.warning} />
                  <Text accessibilityRole="header" style={{ flex: 1, fontSize: 13, color: Palette.text, fontFamily: Fonts.semiBold }}>Tus favoritas</Text>
                  <Text style={{ fontSize: 12, color: Palette.textMuted }}>{favoritos.length}</Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Gap.sm }}>
                  {favoritos.map((fav) => (
                    <TouchableOpacity key={fav.id} accessibilityRole="button" accessibilityLabel={`Abrir liga favorita ${fav.nombre}`}
                      onPress={() => guard(() => router.push({ pathname: "/(public)/liga/[id]", params: { id: fav.id } }))}
                      style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm, width: 180, padding: Pad.sm, backgroundColor: Palette.surface, borderRadius: Radius.md, borderWidth: 1, borderColor: Palette.border }}>
                      <LogoImage uri={fav.logo ?? fav.cancha} size={36} ring={Palette.warning} fallbackText={fav.nombre} />
                      <Text numberOfLines={2} style={{ flex: 1, fontSize: 12, color: Palette.text, fontFamily: Fonts.medium }}>{fav.nombre}</Text>
                      <MaterialIcons name="chevron-right" size={16} color={Palette.textMuted} />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            ) : null}

          </View>
        }
        ListEmptyComponent={error ? (
          <ErrorState message={(error as Error).message} onRetry={handleRefresh} />
        ) : ligas.length === 0 && !initialLoading ? (
          <View style={{ gap: Gap.sm }}>
            <EmptyState message="No encontramos ligas con esta búsqueda" icon="search-off" />
            {hasAnyFilter || search ? <TouchableOpacity accessibilityRole="button" onPress={() => { clearAll(); setSearch("") }}
              style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: Pad.base, backgroundColor: Palette.cyan10, borderRadius: Radius.md }}>
              <Text style={{ color: Palette.cyan, fontSize: 13, fontFamily: Fonts.semiBold }}>Limpiar búsqueda y filtros</Text>
            </TouchableOpacity> : null}
          </View>
        ) : null}
        ListFooterComponent={
          initialLoading ? (
            <View style={{ paddingVertical: Pad.base, alignItems: "center" }}>
              <ActivityIndicator size="large" color={Palette.cyan} />
            </View>
          ) : loadingNextPage ? (
            <View style={{ paddingVertical: Pad.base, alignItems: "center" }}>
              <ActivityIndicator size="small" color={Palette.cyan} />
            </View>
          ) : null
        }
      />
      </View>
      </KeyboardAvoidingView>

      <AppBottomSheetModal visible={filterOpen} onClose={() => setFilterOpen(false)} title="Filtros" snapPoints={["65%"]}>
        <View style={{ gap: Gap.md }}>
          <Text style={{ color: Palette.textMuted, fontSize: 13, fontFamily: Fonts.sans }}>Elige una opción por grupo. Tócala otra vez para quitarla.</Text>
          {lookups.isLoading ? <ActivityIndicator color={Palette.cyan} /> : null}
          <AccordionFilterSection title="Categoría" icon="category" items={lookups.categorias} selected={selectedCategoriaIds} onToggle={(id) => setSelectedCategoriaIds((p) => toggleSingleFilter(p, id))} isExpanded={expandedSections.has("categoria")} onToggleExpand={() => toggleSection("categoria")} />
          <AccordionFilterSection title="Tipo" icon="sports" items={lookups.tipos} selected={selectedTipoIds} onToggle={(id) => setSelectedTipoIds((p) => toggleSingleFilter(p, id))} isExpanded={expandedSections.has("tipo")} onToggleExpand={() => toggleSection("tipo")} />
          <AccordionFilterSection title="Estado" icon="flag" items={lookups.estadosLiga} selected={selectedEstadoIds} onToggle={(id) => setSelectedEstadoIds((p) => toggleSingleFilter(p, id))} isExpanded={expandedSections.has("estado")} onToggleExpand={() => toggleSection("estado")} />
          {hasAnyFilter ? (
            <TouchableOpacity onPress={clearAll} style={{ alignSelf: "center", paddingVertical: Pad.md }}>
              <Text style={{ fontSize: 14, color: Palette.danger, fontWeight: "600" }}>Limpiar todos</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity accessibilityRole="button" onPress={() => setFilterOpen(false)}
            style={{ minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: Radius.md, backgroundColor: Palette.cyan }}>
            <Text style={{ color: Palette.onAccent, fontSize: 14, fontFamily: Fonts.semiBold }}>Ver resultados</Text>
          </TouchableOpacity>
        </View>
      </AppBottomSheetModal>
    </View>
  )
}
