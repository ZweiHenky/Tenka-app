import { useEffect, useRef, useState } from "react"
import { View, Text, TouchableOpacity, Image } from "react-native"
import { router, useIsFocused } from "expo-router"
import { useTourGuide } from "@wrack/react-native-tour-guide"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { MaterialIcons } from "@expo/vector-icons"
import { tourConfig, tourYaCompletado } from "@/shared/utils/tour-config"
import { Radius, Pad, Gap, usePalette, Fonts } from "@/constants/theme"
import { useMyProfile } from "@/features/jugador/hooks/useJugadores"
import PendingPhones from "@/features/jugador/components/PendingPhones"
import { needsPhone } from "@/features/jugador/utils/player-phone"
import { useCampeonatosJugador } from "@/features/division-campeon/hooks/useDivisionCampeon"
import PlayerAchievementsCard from "@/features/player/components/PlayerAchievementsCard"
import { authClient } from "@/infrastructure/auth/client"
import { POSICIONES_JUGADOR } from "@/domain/interfaces/player"
import CustomHeader from "@/shared/components/CustomHeader"
import LoadingScreen from "@/shared/components/LoadingScreen"
import ErrorState from "@/shared/components/ErrorState"
import EmptyState from "@/shared/components/EmptyState"
import PullToRefresh from "@/shared/components/PullToRefresh"
import QrCard from "@/shared/components/QrCard"
import { useNavGuard } from "@/shared/hooks/useNavGuard"

export default function MyProfileScreen() {
  const palette = usePalette()
  const guard = useNavGuard()
  const focused = useIsFocused()
  const insets = useSafeAreaInsets()
  const { data: session, isPending } = authClient.useSession()
  const { data: jugador, isLoading, error, refetch } = useMyProfile(focused && !isPending && !!session?.user, true)
  const pending = !!jugador && needsPhone(jugador)
  const { data: logros = [] } = useCampeonatosJugador(jugador?.id, !!session?.user && !pending)
  const [refreshing, setRefreshing] = useState(false)
  const actionRef = useRef<any>(null)
  const started = useRef(false)
  const { startTour } = useTourGuide()
  const edit = () => guard(() => router.push("/(drawer)/my-profile/form"))

  useEffect(() => {
    if (!focused || isPending || isLoading || error || !session?.user || pending || started.current) return
    let active = true
    void tourYaCompletado("player-identity-v2").then((seen) => {
      if (!active || seen || !actionRef.current) return
      started.current = true
      startTour([{ id: "player-identity", targetRef: actionRef, title: jugador ? "Tu identidad deportiva" : "Crea tu perfil", description: "Registra tu teléfono privado y una foto del rostro. Comparte tu código o QR para que te agreguen a los equipos. La revisión es presencial.", spotlightPadding: 8, tooltipPosition: "bottom" }], tourConfig({ palette, tourId: "player-identity-v2", insets }))
    })
    return () => { active = false }
  }, [focused, isPending, isLoading, error, session?.user, jugador, pending, startTour, insets, palette])

  const card = { backgroundColor: palette.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: palette.border, padding: Pad.xl, gap: Gap.md }
  return <View style={{ flex: 1, backgroundColor: palette.black }}>
    <CustomHeader title="Mi perfil" rightActions={jugador && !pending ? [{ icon: "edit", onPress: edit, ref: actionRef, bg: palette.cyan, color: palette.onAccent }] : []} />
    {isPending || isLoading ? <LoadingScreen />
      : !session?.user ? <EmptyState message="Inicia sesión para ver tu perfil" actionLabel="Iniciar sesión" onAction={() => guard(() => router.push("/(auth)/sign-in"))} />
        : error && !jugador ? <ErrorState message="No se pudo consultar tu perfil" onRetry={() => refetch()} />
          : <PullToRefresh keyboardAware refreshing={refreshing} onRefresh={async () => { setRefreshing(true); try { await refetch() } finally { setRefreshing(false) } }}>
            <View collapsable={false} style={{ padding: Pad.xl, gap: Gap.lg, paddingBottom: 48 }}>
              {error ? <ErrorState message="No se pudo actualizar; mostramos tu perfil guardado" onRetry={() => refetch()} /> : null}
              {/* Keep separate native parents when the cache replaces the empty state
                  with a saved profile, including while this screen is behind the form. */}
              {!jugador ? <View key="empty-profile" collapsable={false} style={card}>
                <Text style={{ color: palette.text, fontFamily: Fonts.display, fontSize: 20 }}>Crea tu perfil de jugador</Text>
                <Text style={{ color: palette.textSecondary }}>Necesitas teléfono y foto del rostro para participar. Si ya te registraron, contacta a soporte para recuperar ese perfil y conservar tu historial.</Text>
                <TouchableOpacity ref={actionRef} accessibilityRole="button" onPress={edit} style={{ minHeight: 48, backgroundColor: palette.cyan, borderRadius: Radius.md, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: palette.onAccent, fontFamily: Fonts.semiBold }}>Crear perfil</Text>
                </TouchableOpacity>
              </View> : pending ? <PendingPhones key={jugador.id} players={[jugador]} onEdit={edit} refresh={refetch} />
              : <View key={`profile:${jugador.id}`} collapsable={false} style={{ gap: Gap.lg }}>
                <View style={{ ...card, alignItems: "center" }}>
                  {jugador.foto ? <Image source={{ uri: jugador.foto }} style={{ width: 100, height: 100, borderRadius: Radius.full }} /> : <MaterialIcons name="person" size={72} color={palette.textMuted} />}
                  <Text selectable style={{ color: palette.text, fontFamily: Fonts.displayBold, fontSize: 22, textAlign: "center" }}>{jugador.nombre}</Text>
                  <Text style={{ color: palette.cyan }}>{POSICIONES_JUGADOR.find((p) => p.id === jugador.posicion)?.nombre ?? jugador.posicion}</Text>
                  {jugador.edad != null ? <Text style={{ color: palette.textSecondary }}>{jugador.edad} años</Text> : null}
                </View>
                {!jugador.foto ? <View style={card}>
                  <Text style={{ color: palette.text, fontFamily: Fonts.semiBold }}>Completa tu identidad para participar</Text>
                  <TouchableOpacity accessibilityRole="button" onPress={edit} style={{ minHeight: 48, justifyContent: "center" }}><Text style={{ color: palette.cyan }}>Completar foto</Text></TouchableOpacity>
                </View> : null}
                {jugador.codigoPublico ? <>
                  <QrCard value={`tenka:jugador:${jugador.codigoPublico}`} label="Tu código de jugador" hint="Compártelo con tu capitán para que te agregue a su equipo." shareTitle={`Perfil de ${jugador.nombre}`} />
                </> : null}
                <PlayerAchievementsCard logros={logros} />
                <View style={card}>
                  <Text style={{ color: palette.text, fontFamily: Fonts.display, fontSize: 16 }}>Dorsales por equipo</Text>
                  {jugador.equipos?.length ? jugador.equipos.map((entry) => <TouchableOpacity key={entry.equipoId} accessibilityRole="button" onPress={() => guard(() => router.push({ pathname: "/(public)/equipo/[id]", params: { id: entry.equipoId } }))} style={{ minHeight: 48, flexDirection: "row", gap: Gap.md, alignItems: "center" }}>
                    <Text style={{ color: palette.cyan, fontFamily: Fonts.displayBold }}>#{entry.dorsal}</Text>
                    <Text style={{ flex: 1, color: palette.text }}>{entry.equipo?.nombre ?? "Equipo"}</Text>
                    <MaterialIcons name="chevron-right" size={20} color={palette.textMuted} />
                  </TouchableOpacity>) : <Text style={{ color: palette.textMuted }}>Aún no perteneces a ningún equipo. Comparte tu código con tu capitán.</Text>}
                </View>
              </View>}
            </View>
          </PullToRefresh>}
  </View>
}
