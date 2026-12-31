import { useEffect, useState, useRef } from "react"
import { View, Text, TouchableOpacity, Image, ActivityIndicator, Keyboard, Platform } from "react-native"
import FormTextField from "@/shared/components/FormTextField"
import { router, useLocalSearchParams, useIsFocused } from "expo-router"
import { useTourGuide } from "@wrack/react-native-tour-guide"
import { tourConfig, tourYaCompletado } from "@/shared/utils/tour-config"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useQuery } from "@tanstack/react-query"
import { MaterialIcons } from "@expo/vector-icons"
import { Radius, Pad, Gap, usePalette, Fonts } from "@/constants/theme"
import LogoImage from "@/shared/components/LogoImage"
import { useTeam } from "@/features/team/hooks/useTeams"
import { useAssignJugadorToTeam, useBuscarJugadorParaEquipo, useRemoveJugadorFromTeam, useUpdateJugador, useJugadores } from "@/features/jugador/hooks/useJugadores"
import PendingPhones from "@/features/jugador/components/PendingPhones"
import { pendingTeamPhones } from "@/features/jugador/utils/player-phone"
import { POSICIONES_JUGADOR, type BuscarJugadorEquipoResult } from "@/domain/interfaces/player"
import QRScannerModal from "@/shared/components/QRScannerModal"
import { parsePlayerCode } from "@/features/jugador/utils/player-code"
import { usePlayerQrGallery } from "@/features/jugador/hooks/usePlayerQrGallery"
import { divisionEquipoApi } from "@/features/division-equipo/api/division-equipo"
import { authClient } from "@/infrastructure/auth/client"
import CustomHeader from "@/shared/components/CustomHeader"
import LoadingScreen from "@/shared/components/LoadingScreen"
import ErrorState from "@/shared/components/ErrorState"
import PullToRefresh from "@/shared/components/PullToRefresh"
import EmptyState from "@/shared/components/EmptyState"
import ConfirmationModal from "@/shared/components/ConfirmationModal"
import AppBottomSheetModal from "@/shared/components/AppBottomSheetModal"
import { TabBar } from "@/shared/components/TabBar"
import TeamAchievementsList from "@/features/team/components/TeamAchievementsList"
import { useCampeonatosEquipo } from "@/features/division-campeon/hooks/useDivisionCampeon"
import { useToast } from "@/shared/components/Toast"
import TeamDetailHeaderCard from "@/features/team/components/TeamDetailHeaderCard"
import AdBanner from "@/features/ads/AdBanner"
import { useNavGuard } from "@/shared/hooks/useNavGuard"
import { parseDorsal } from "@/features/jugador/utils/dorsal"

function formatPosicion(posicion: string) {
  return POSICIONES_JUGADOR.find((p) => p.id === posicion)?.nombre ?? posicion
}

export default function TeamDetailScreen() {
  const Palette = usePalette()
  const toast = useToast()
  const guard = useNavGuard()
  const { id } = useLocalSearchParams<{ id: string }>()
  const [tab, setTab] = useState<"jugadores" | "divisiones" | "logros">("jugadores")
  const isFocused = useIsFocused()
  const { data: team, isLoading, error, refetch } = useTeam(id, isFocused)
  const { data: jugadores = [], isLoading: loadingPlayers, error: playersError, refetch: refetchPlayers } = useJugadores(id, isFocused && tab === "jugadores")
  const { data: divisionLinks = [], isLoading: loadingDivisionLinks, refetch: refetchDivisionLinks } = useQuery({
    queryKey: ["division-equipos", "equipo", id],
    queryFn: () => divisionEquipoApi.findByEquipo(id!),
    enabled: isFocused && tab === "divisiones" && !!id,
  })
  const buscarJugador = useBuscarJugadorParaEquipo()
  const assignJugador = useAssignJugadorToTeam()
  const updateJugador = useUpdateJugador()
  const removeJugadorFromTeam = useRemoveJugadorFromTeam()
  const [refreshing, setRefreshing] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; jugadorId: string; nombre: string } | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [qrOptionsOpen, setQrOptionsOpen] = useState(false)
  const [playerCode, setPlayerCode] = useState("")
  const [scannerOpen, setScannerOpen] = useState(false)
  const scannedRef = useRef(false)
  const [dorsal, setDorsal] = useState("")
  const [foundPlayer, setFoundPlayer] = useState<BuscarJugadorEquipoResult | null>(null)
  const [flowError, setFlowError] = useState("")
  const [editTarget, setEditTarget] = useState<{ jugadorId: string; nombre: string; dorsal: number } | null>(null)
  const [editDorsal, setEditDorsal] = useState("")
  const [editError, setEditError] = useState("")
  const [keyboardH, setKeyboardH] = useState(0)

  const newPlayerBtnRef = useRef<any>(null)
  const firstPlayerRef = useRef<any>(null)
  const tabBarRef = useRef<any>(null)
  const scrollRef = useRef<any>(null)
  const scrollOffsetRef = useRef(0)
  const tourStartedRef = useRef(false)
  const [firstPlayerReady, setFirstPlayerReady] = useState(false)

  const insets = useSafeAreaInsets()
  const { data: session } = authClient.useSession()
  const { startTour, endTour } = useTourGuide()

  const pending = team?.esPropio && session?.user && id ? pendingTeamPhones(jugadores, id) : []
  const blocked = searchOpen || scannerOpen || !!deleteTarget || !!editTarget || refreshing || pending.length > 0

  useEffect(() => {
    if (blocked) endTour()
  }, [blocked, endTour])

  useEffect(() => {
    if (!isFocused || isLoading || error || !team || !session?.user || tab !== "jugadores" || blocked) return
    if (tourStartedRef.current) return
    const init = async () => {
      const seen = await tourYaCompletado("team-detail-v1")
      if (seen) { tourStartedRef.current = true; return }
      if (!newPlayerBtnRef.current || !tabBarRef.current) return
      if (jugadores.length > 0 && (!firstPlayerRef.current || !firstPlayerReady)) return
      tourStartedRef.current = true
      const steps: any[] = [
        {
          id: "team-detail-add-player",
          targetRef: newPlayerBtnRef,
           title: "Agrega jugadores",
           description: "Busca un perfil por su código o QR y agrégalo con su dorsal a la plantilla del equipo.",
          spotlightPadding: 8,
          tooltipPosition: "bottom",
        },
      ]
      if (jugadores.length > 0) {
        steps.push({
          id: "team-detail-player",
          targetRef: firstPlayerRef,
          title: "Administra tu plantilla",
           description: "Toca un jugador para consultar su perfil. Usa los iconos para editar su dorsal en este equipo o retirarlo.",
          spotlightPadding: 8,
          tooltipPosition: "top",
        })
      }
      steps.push({
        id: "team-detail-divisions",
        targetRef: tabBarRef,
        title: "Configura cada división",
        description: "Abre Divisiones para elegir qué jugadores participan en cada competencia.",
        spotlightPadding: 8,
        tooltipPosition: "bottom",
      })
      startTour(steps, tourConfig({ palette: Palette, tourId: "team-detail-v1", insets, getCurrentScrollOffset: () => scrollOffsetRef.current }))
    }
    init()
  }, [isFocused, isLoading, error, team, session?.user, tab, blocked, jugadores.length, firstPlayerReady, startTour, endTour, insets, Palette])

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) => setKeyboardH(e.endCoordinates.height))
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardH(0))
    return () => { show.remove(); hide.remove() }
  }, [])

  const { data: logros = [], isLoading: loadingLogros, error: logrosError, refetch: refetchLogros } = useCampeonatosEquipo(id, isFocused && tab === "logros")

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([
        refetch(),
        tab === "jugadores" ? refetchPlayers() : Promise.resolve(),
        tab === "divisiones" ? refetchDivisionLinks() : Promise.resolve(),
        tab === "logros" ? refetchLogros() : Promise.resolve(),
      ])
    } finally {
      setRefreshing(false)
    }
  }

  const resetSearchFlow = () => {
    setQrOptionsOpen(false)
    setPlayerCode("")
    setDorsal("")
    setFoundPlayer(null)
    setFlowError("")
  }

  const closeSearch = () => {
    playerGallery.cancel()
    setSearchOpen(false)
    resetSearchFlow()
  }

  const handleSearch = async (input = playerCode) => {
    if (!id) return
    Keyboard.dismiss()
    const codigo = parsePlayerCode(input)
    if (!codigo) {
      setFoundPlayer(null)
      setFlowError("Ingresa el código de jugador o escanea su QR")
      return
    }
    setFoundPlayer(null)
    setDorsal("")
    setFlowError("")
    try {
      const result = await buscarJugador.mutateAsync({ equipoId: id, codigo })
      if (!result) {
        setFlowError("No encontramos un perfil de jugador con este código")
        return
      }
      setFoundPlayer(result)
      setQrOptionsOpen(false)
    } catch (error: any) {
      setFlowError(error?.response?.status === 404
        ? "No encontramos un perfil de jugador con este código"
        : error?.message || "No se pudo buscar al jugador")
    }
  }

  const playerGallery = usePlayerQrGallery({
    onRead: async (code) => {
      setPlayerCode(code)
      await handleSearch(code)
    },
    onError: setFlowError,
  })

  const handleAssign = async () => {
    if (!id || !foundPlayer || foundPlayer.yaPertenece) return
    const dorsalNumber = parseDorsal(dorsal)
    if (dorsalNumber === null) {
      setFlowError("Ingresa un dorsal válido entre 0 y 999")
      return
    }
    Keyboard.dismiss()
    setFlowError("")
    try {
      await assignJugador.mutateAsync({ equipoId: id, jugadorId: foundPlayer.id, dorsal: dorsalNumber })
      closeSearch()
      toast.success("Jugador agregado al equipo")
    } catch (error: any) {
      setFlowError(error?.message || "No se pudo agregar al jugador")
    }
  }

  const confirmDelete = (jugadorId: string, nombre: string) => {
    setDeleteTarget({ id: jugadorId, jugadorId, nombre })
  }

  const openDorsalEditor = (jugadorId: string, nombre: string, dorsalActual: number) => {
    setEditTarget({ jugadorId, nombre, dorsal: dorsalActual })
    setEditDorsal(String(dorsalActual))
    setEditError("")
  }

  const closeDorsalEditor = () => {
    if (updateJugador.isPending) return
    setEditTarget(null)
    setEditDorsal("")
    setEditError("")
  }

  const handleUpdateDorsal = async () => {
    if (!id || !editTarget) return
    const nextDorsal = parseDorsal(editDorsal)
    if (nextDorsal === null) {
      setEditError("Ingresa un dorsal válido entre 0 y 999")
      return
    }
    if (nextDorsal === editTarget.dorsal) {
      closeDorsalEditor()
      return
    }

    Keyboard.dismiss()
    setEditError("")
    try {
      await updateJugador.mutateAsync({ id: editTarget.jugadorId, data: { equipoId: id, dorsal: nextDorsal } })
      setEditTarget(null)
      setEditDorsal("")
      toast.success("Dorsal actualizado")
    } catch (error: any) {
      setEditError(error?.message || "No se pudo actualizar el dorsal")
    }
  }

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return
    removeJugadorFromTeam.mutate({ jugadorId: deleteTarget.id, equipoId: id! }, {
      onSuccess: () => { toast.success("Jugador eliminado del equipo"); setDeleteTarget(null) },
      onError: () => { toast.error("Error al eliminar jugador"); setDeleteTarget(null) },
    })
  }

  if (isLoading) {
    return <View style={{ flex: 1, backgroundColor: Palette.black }}><CustomHeader title="Equipo" onBack={() => router.back()} /><LoadingScreen /></View>
  }

  if (error || !team) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title="Equipo" onBack={() => router.back()} />
        <ErrorState message={error ? (error as Error).message : "Equipo no encontrado"} onRetry={() => refetch()} fullScreen />
      </View>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: Palette.black }}>
      <CustomHeader title={team.nombre} onBack={() => router.back()} />
      <PullToRefresh keyboardAware scrollRef={scrollRef} onScroll={(e) => { scrollOffsetRef.current = e.nativeEvent.contentOffset.y }} refreshing={refreshing} onRefresh={handleRefresh}>
        <View style={{ padding: Pad.xl, gap: Gap.lg, paddingBottom: 48 }}>
          <TeamDetailHeaderCard nombre={team.nombre} logo={team.logo} codigo={team.codigo} />
          {pending.length > 0 && <View style={{ display: tab === "jugadores" ? "flex" : "none" }}>
            <PendingPhones key={`${session?.user.id}:${id}`} teamId={id} players={pending} refresh={refetchPlayers}
              onEdit={(player) => guard(() => router.push({ pathname: "/(drawer)/team/player-form", params: { equipoId: id!, jugadorId: player.id } }))} />
          </View>}
          <AdBanner />
          <View ref={tabBarRef}>
             <TabBar
               tabs={[{ key: "jugadores", label: "Jugadores" }, { key: "divisiones", label: "Divisiones" }, { key: "logros", label: "Logros" }]}
               activeTab={tab}
               onTabChange={(nextTab) => setTab(nextTab as "jugadores" | "divisiones" | "logros")}
             />
           </View>

          {tab === "jugadores" ? (
          <View style={{ gap: Gap.sm }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.semiBold, textTransform: "uppercase", letterSpacing: 0.5 }}>Jugadores</Text>
               <TouchableOpacity ref={newPlayerBtnRef} accessibilityRole="button" accessibilityLabel="Agregar jugador" onPress={() => setSearchOpen(true)} style={{ backgroundColor: Palette.cyan, borderRadius: Radius.md, paddingVertical: Pad.sm, paddingHorizontal: Pad.md }}>
                 <Text style={{ color: Palette.onAccent, fontFamily: Fonts.semiBold, fontSize: 12 }}>Agregar jugador</Text>
              </TouchableOpacity>
            </View>
           <Text style={{ color: Palette.textMuted, fontSize: 12 }}>Cada dorsal pertenece únicamente a este equipo</Text>
            {loadingPlayers ? (
              <ActivityIndicator color={Palette.cyan} />
            ) : playersError && !jugadores.length ? (
              <ErrorState message="No se pudieron consultar los jugadores" onRetry={() => refetchPlayers()} />
            ) : jugadores.length === 0 ? (
              <EmptyState message="Este equipo todavía no tiene jugadores" icon="groups" />
            ) : (
              jugadores.map((j, i) => {
                 const dorsal = j.equipos?.find((equipo) => equipo.equipoId === id)?.dorsal
                const card = (
                  <TouchableOpacity key={j.id} activeOpacity={0.8} onPress={() => guard(() => router.push({ pathname: "/(public)/jugador/[id]", params: { id: j.id, returnTeamId: id! } }))} style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.border, padding: Pad.sm }}>
                    <View style={{ width: 48, height: 48, borderRadius: Radius.full, overflow: "hidden", backgroundColor: Palette.surfaceLight }}>
                       <Image source={j.foto ? { uri: j.foto } : require("@/assets/ejemplos/logo.png")} style={{ width: 48, height: 48 }} resizeMode="cover" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 15 }}>{j.nombre}</Text>
                        <Text style={{ color: Palette.textMuted, fontSize: 12 }}>{formatPosicion(j.posicion)} · Dorsal #{dorsal ?? "-"}</Text>
                        {j.equipoGestorId === id ? <Text style={{ color: Palette.cyan, fontSize: 12 }}>Sin cuenta · Administrado por el equipo</Text> : null}
                     </View>
                     {dorsal != null ? (
                       <TouchableOpacity
                         accessibilityRole="button"
                         accessibilityLabel={j.equipoGestorId === id ? `Editar perfil de ${j.nombre}` : `Editar dorsal de ${j.nombre}`}
                         onPress={(event) => { event.stopPropagation(); if (j.equipoGestorId === id) guard(() => router.push({ pathname: "/(drawer)/team/player-form", params: { equipoId: id!, jugadorId: j.id } })); else openDorsalEditor(j.id, j.nombre, dorsal) }}
                         style={{ padding: Pad.sm }}
                       >
                         <MaterialIcons name="edit" size={20} color={Palette.cyan} />
                       </TouchableOpacity>
                     ) : null}
                     <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Eliminar a ${j.nombre} del equipo`} onPress={(event) => { event.stopPropagation(); confirmDelete(j.id, j.nombre) }} style={{ padding: Pad.sm }}>
                       <MaterialIcons name="delete-outline" size={20} color={Palette.danger} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                )
                if (i === 0) {
                  return <View key={j.id} ref={firstPlayerRef} onLayout={() => setFirstPlayerReady(true)}>{card}</View>
                }
                return card
              })
            )}
          </View>
          ) : null}

          {tab === "logros" ? (
            <View style={{ gap: Gap.sm }}>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.semiBold, textTransform: "uppercase", letterSpacing: 0.5 }}>Logros</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 12 }}>Divisiones que ha ganado el equipo</Text>
              {loadingLogros ? (
                <ActivityIndicator color={Palette.cyan} />
              ) : logrosError ? (
                <ErrorState message={(logrosError as Error).message} onRetry={() => refetchLogros()} />
              ) : (
                <TeamAchievementsList logros={logros} />
              )}
            </View>
          ) : null}

          {tab === "divisiones" ? (
            <View style={{ gap: Gap.sm }}>
              <Text style={{ color: Palette.textSecondary, fontSize: 12, fontFamily: Fonts.semiBold, textTransform: "uppercase", letterSpacing: 0.5 }}>Divisiones del equipo</Text>
              <Text style={{ color: Palette.textMuted, fontSize: 12 }}>Aquí habilitas jugadores para cada división</Text>
              {loadingDivisionLinks ? (
                <ActivityIndicator color={Palette.cyan} />
              ) : divisionLinks.length === 0 ? (
                <EmptyState message="Este equipo no está asignado a divisiones" icon="emoji-events" />
              ) : (
                divisionLinks.map((link) => {
                  const division = link.division
                  return (
                    <TouchableOpacity key={link.divisionId} activeOpacity={0.8} onPress={() => guard(() => router.push(`/(drawer)/team/${id}/divisions/${link.divisionId}`))} style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surface, borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.border, padding: Pad.base }}>
                      <LogoImage uri={division?.liga?.logo} size={46} backgroundColor={Palette.surfaceLight} ring={Palette.cyan20} ringWidth={1} radius={Radius.lg} />
                      <View style={{ flex: 1 }}>
                         <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 15 }}>{division?.nombre ?? link.divisionId}</Text>
                         <Text style={{ color: Palette.textMuted, fontSize: 12 }}>{division ? `${division.liga?.nombre ?? "Liga"} · ${division.categoria?.nombre ?? "Sin categoría"}` : "Liga"}</Text>
                      </View>
                      {division?.estadoLiga?.nombre ? (
                        <View style={{ backgroundColor: Palette.cyan10, borderRadius: Radius.full, paddingHorizontal: Pad.sm, paddingVertical: Pad.micro }}>
                          <Text style={{ color: Palette.cyan, fontSize: 11, fontFamily: Fonts.semiBold }}>{division.estadoLiga.nombre}</Text>
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  )
                })
              )}
            </View>
          ) : null}
        </View>
      </PullToRefresh>

       <AppBottomSheetModal visible={searchOpen} onClose={closeSearch} title={foundPlayer ? "Agregar jugador" : "Agregar jugador al equipo"} snapPoints={["75%"]}>
         {!foundPlayer ? <View style={{ gap: Gap.sm, paddingBottom: Pad.base }}>
           <TouchableOpacity accessibilityRole="button" onPress={() => { closeSearch(); guard(() => router.push({ pathname: "/(drawer)/team/player-form", params: { equipoId: id! } })) }} style={{ minHeight: 48, padding: Pad.md, borderRadius: Radius.md, borderWidth: 1, borderColor: Palette.cyan, justifyContent: "center" }}>
             <Text style={{ color: Palette.cyan, fontFamily: Fonts.semiBold }}>Registrar jugador sin cuenta</Text>
             <Text style={{ color: Palette.textMuted, fontSize: 12 }}>Exclusivo de este equipo · Requiere teléfono y foto</Text>
           </TouchableOpacity>
           <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.semiBold }}>O buscar un perfil existente</Text>
         </View> : null}
         {!foundPlayer ? <View key="player-search" collapsable={false} style={{ gap: Gap.md }}>
         <View style={{ gap: Gap.sm }}>
              <FormTextField
                 inSheet label="Código de jugador" icon="qr-code" hint="Pega el código público de 32 caracteres, escanea el QR o elige una imagen de la galería."
                accessibilityLabel="Código del jugador"
               editable={!buscarJugador.isPending && !playerGallery.busy}
                value={playerCode}
               onChangeText={(value) => {
                  setPlayerCode(value.toUpperCase())
                 setFoundPlayer(null)
                 setDorsal("")
                 setFlowError("")
               }}
                onSubmitEditing={() => handleSearch()}
               returnKeyType="search"
                 placeholder="Código de jugador"
                keyboardType="phone-pad"
                autoCorrect={false}
                maxLength={64}
              />
           <TouchableOpacity
             accessibilityRole="button"
              accessibilityLabel="Buscar jugador por código"
             accessibilityState={{ disabled: buscarJugador.isPending || playerGallery.busy }}
             disabled={buscarJugador.isPending || playerGallery.busy}
              onPress={() => handleSearch()}
             style={{ minHeight: 48, borderRadius: Radius.md, backgroundColor: Palette.cyan, alignItems: "center", justifyContent: "center", opacity: buscarJugador.isPending ? 0.6 : 1 }}
           >
              {buscarJugador.isPending ? <ActivityIndicator size="small" color={Palette.onAccent} /> : <Text style={{ color: Palette.onAccent, fontFamily: Fonts.semiBold }}>Buscar</Text>}
           </TouchableOpacity>
          </View>

          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Buscar jugador por QR"
            accessibilityState={{ expanded: qrOptionsOpen, disabled: buscarJugador.isPending || playerGallery.busy }}
            disabled={buscarJugador.isPending || playerGallery.busy}
            onPress={() => { Keyboard.dismiss(); setQrOptionsOpen(!qrOptionsOpen) }}
            style={{ minHeight: 48, borderRadius: Radius.md, borderWidth: 1, borderColor: Palette.border, flexDirection: "row", gap: Gap.sm, justifyContent: "center", alignItems: "center" }}>
            <MaterialIcons name="qr-code-scanner" size={20} color={Palette.cyan} />
            <Text style={{ color: Palette.cyan, fontFamily: Fonts.medium }}>Buscar por QR</Text>
            <MaterialIcons name={qrOptionsOpen ? "expand-less" : "expand-more"} size={20} color={Palette.cyan} />
          </TouchableOpacity>

          {qrOptionsOpen ? <View collapsable={false} style={{ gap: Gap.sm }}>
          <TouchableOpacity accessibilityRole="button" disabled={buscarJugador.isPending || playerGallery.busy || assignJugador.isPending} onPress={() => { closeSearch(); setQrOptionsOpen(true); scannedRef.current = false; setScannerOpen(true) }} style={{ minHeight: 48, justifyContent: "center", alignItems: "center" }}>
            <Text style={{ color: Palette.cyan }}>Escanear QR del jugador</Text>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Elegir QR del jugador de la galería"
            accessibilityState={{ disabled: buscarJugador.isPending || playerGallery.busy || assignJugador.isPending, busy: playerGallery.busy }}
            disabled={buscarJugador.isPending || playerGallery.busy || assignJugador.isPending}
            onPress={() => { Keyboard.dismiss(); void playerGallery.open() }}
            style={{ minHeight: 48, borderRadius: Radius.md, borderWidth: 1, borderColor: Palette.border, flexDirection: "row", gap: Gap.sm, justifyContent: "center", alignItems: "center" }}>
            {playerGallery.busy ? <ActivityIndicator size="small" color={Palette.cyan} /> : <MaterialIcons name="photo-library" size={20} color={Palette.cyan} />}
            <Text style={{ color: Palette.cyan, fontFamily: Fonts.medium }}>{playerGallery.busy ? "Leyendo QR…" : "Elegir QR de la galería"}</Text>
          </TouchableOpacity>
          </View> : null}
         </View> : null}

          {foundPlayer ? (
            <View key={`found-player:${foundPlayer.id}`} collapsable={false} style={{ gap: Gap.md }}>
             <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.border, padding: Pad.base }}>
                <Image source={foundPlayer.foto ? { uri: foundPlayer.foto } : require("@/assets/ejemplos/logo.png")} style={{ width: 52, height: 52, borderRadius: Radius.full }} resizeMode="cover" />
               <View style={{ flex: 1, gap: Gap.micro }}>
                 <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 15 }}>{foundPlayer.nombre}</Text>
                 <Text style={{ color: Palette.textMuted, fontSize: 12 }}>{formatPosicion(foundPlayer.posicion)}</Text>
              </View>
              </View>
              <Text style={{ color: Palette.textSecondary }}>Revisa la foto y el nombre antes de agregarlo. Antes del partido, compara la ficha con el jugador presente y su identificación.</Text>
             {foundPlayer.yaPertenece ? (
               <>
                 <View style={{ backgroundColor: Palette.cyan10, borderRadius: Radius.md, padding: Pad.md }}>
                   <Text style={{ color: Palette.cyan, fontFamily: Fonts.medium }}>Este jugador ya pertenece al equipo · Dorsal #{foundPlayer.dorsal ?? "-"}</Text>
                 </View>
                 <TouchableOpacity accessibilityRole="button" accessibilityLabel="Jugador ya agregado al equipo" accessibilityState={{ disabled: true }} disabled style={{ minHeight: 48, borderRadius: Radius.md, backgroundColor: Palette.cyan, alignItems: "center", justifyContent: "center", opacity: 0.45 }}>
                    <Text style={{ color: Palette.onAccent, fontFamily: Fonts.semiBold }}>Agregar al equipo</Text>
                 </TouchableOpacity>
               </>
             ) : (
               <>
                 <View style={{ gap: Gap.sm }}>
                    <FormTextField
                      inSheet label="Dorsal en este equipo" icon="tag" editable={!assignJugador.isPending && !playerGallery.busy}
                     accessibilityLabel="Dorsal del jugador"
                     value={dorsal}
                     onChangeText={(value) => { setDorsal(value.replace(/\D/g, "")); setFlowError("") }}
                     onSubmitEditing={handleAssign}
                     returnKeyType="done"
                     placeholder="10"
                     keyboardType="number-pad"
                     maxLength={3}
                   />
                 </View>
                 <TouchableOpacity
                   accessibilityRole="button"
                   accessibilityLabel="Agregar jugador al equipo"
                   accessibilityState={{ disabled: assignJugador.isPending || playerGallery.busy }}
                   disabled={assignJugador.isPending || playerGallery.busy}
                   onPress={handleAssign}
                   style={{ minHeight: 48, borderRadius: Radius.md, backgroundColor: Palette.cyan, alignItems: "center", justifyContent: "center", opacity: assignJugador.isPending ? 0.6 : 1 }}
                 >
                    {assignJugador.isPending ? <ActivityIndicator size="small" color={Palette.onAccent} /> : <Text style={{ color: Palette.onAccent, fontFamily: Fonts.semiBold }}>Agregar al equipo</Text>}
                 </TouchableOpacity>
               </>
              )}
              <TouchableOpacity accessibilityRole="button" disabled={assignJugador.isPending || playerGallery.busy} onPress={resetSearchFlow} style={{ minHeight: 48, justifyContent: "center", alignItems: "center" }}>
                <Text style={{ color: Palette.cyan, fontFamily: Fonts.medium }}>Buscar otro jugador</Text>
              </TouchableOpacity>
           </View>
         ) : null}

         {flowError ? <Text accessibilityRole="alert" style={{ color: Palette.danger, fontFamily: Fonts.medium, fontSize: 13 }}>{flowError}</Text> : null}
         <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cancelar búsqueda" onPress={closeSearch} style={{ minHeight: 48, borderRadius: Radius.md, borderWidth: 1, borderColor: Palette.danger, backgroundColor: Palette.danger10, alignItems: "center", justifyContent: "center" }}>
           <Text style={{ color: Palette.danger, fontFamily: Fonts.medium }}>Cancelar</Text>
         </TouchableOpacity>
         {keyboardH ? <View style={{ height: keyboardH }} /> : null}
         </AppBottomSheetModal>

       <AppBottomSheetModal visible={!!editTarget} onClose={closeDorsalEditor} title="Editar dorsal" snapPoints={["55%"]}>
         <View style={{ gap: Gap.lg }}>
           <View style={{ gap: Gap.micro }}>
             <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 16 }}>{editTarget?.nombre}</Text>
             <Text style={{ color: Palette.textMuted, fontSize: 13 }}>Dorsal en {team.nombre}</Text>
           </View>
           <View style={{ gap: Gap.sm }}>
              <FormTextField
                inSheet label="Número de dorsal" icon="tag" error={editError}
               accessibilityLabel="Nuevo dorsal del jugador en este equipo"
               autoFocus
               editable={!updateJugador.isPending}
               value={editDorsal}
               onChangeText={(value) => { setEditDorsal(value.replace(/\D/g, "")); setEditError("") }}
               onSubmitEditing={handleUpdateDorsal}
               returnKeyType="done"
               placeholder="10"
               keyboardType="number-pad"
               maxLength={3}
               selectTextOnFocus
             />
           </View>
           <TouchableOpacity
             accessibilityRole="button"
             accessibilityLabel="Guardar nuevo dorsal"
             accessibilityState={{ disabled: updateJugador.isPending }}
             disabled={updateJugador.isPending}
             onPress={handleUpdateDorsal}
             style={{ minHeight: 48, borderRadius: Radius.md, backgroundColor: Palette.cyan, alignItems: "center", justifyContent: "center", opacity: updateJugador.isPending ? 0.6 : 1 }}
           >
              {updateJugador.isPending ? <ActivityIndicator size="small" color={Palette.onAccent} /> : <Text style={{ color: Palette.onAccent, fontFamily: Fonts.semiBold }}>Guardar dorsal</Text>}
           </TouchableOpacity>
           <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cancelar edición de dorsal" disabled={updateJugador.isPending} onPress={closeDorsalEditor} style={{ minHeight: 48, borderRadius: Radius.md, borderWidth: 1, borderColor: Palette.border, alignItems: "center", justifyContent: "center", opacity: updateJugador.isPending ? 0.5 : 1 }}>
             <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.medium }}>Cancelar</Text>
           </TouchableOpacity>
           {keyboardH ? <View style={{ height: keyboardH }} /> : null}
         </View>
       </AppBottomSheetModal>

       <QRScannerModal visible={scannerOpen} promptText="Escanea el QR del perfil de jugador" onClose={() => { setScannerOpen(false); setSearchOpen(true) }} onBarcodeScanned={({ data }) => {
         if (scannedRef.current) return
         scannedRef.current = true
         setScannerOpen(false)
         setPlayerCode(parsePlayerCode(data) ?? "")
         setSearchOpen(true)
         void handleSearch(data)
       }} />

      <ConfirmationModal
        visible={!!deleteTarget}
        title="Eliminar jugador"
        message={`¿Eliminar a **${deleteTarget?.nombre}** del equipo?`}
        highlightText={deleteTarget?.nombre ?? ""}
        confirmLabel="Eliminar"
        variant="danger"
        loading={removeJugadorFromTeam.isPending}
        onConfirm={handleDeleteConfirm}
        onClose={() => setDeleteTarget(null)}
      />

    </View>
  )
}
