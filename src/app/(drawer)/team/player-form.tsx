import { View } from "react-native"
import { useLocalSearchParams } from "expo-router"
import { usePalette } from "@/constants/theme"
import { authClient } from "@/infrastructure/auth/client"
import { useTeam } from "@/features/team/hooks/useTeams"
import { useJugador } from "@/features/jugador/hooks/useJugadores"
import PlayerProfileForm from "@/features/jugador/components/PlayerProfileForm"
import LoadingScreen from "@/shared/components/LoadingScreen"
import ErrorState from "@/shared/components/ErrorState"
import CustomHeader from "@/shared/components/CustomHeader"

export default function TeamPlayerFormScreen() {
  const palette = usePalette()
  const { equipoId, jugadorId } = useLocalSearchParams<{ equipoId: string; jugadorId?: string }>()
  const { data: session, isPending } = authClient.useSession()
  const team = useTeam(equipoId)
  const player = useJugador(jugadorId)
  let content
  if (isPending || team.isLoading || (jugadorId && player.isLoading)) content = <LoadingScreen />
  else if (team.error || player.error) content = <ErrorState message="No se pudieron consultar los datos" onRetry={() => { void team.refetch(); if (jugadorId) void player.refetch() }} />
  else if (!team.data || !session?.user || !team.data.esPropio) content = <ErrorState message="No puedes administrar este equipo" />
  else if (jugadorId && (!player.data || player.data.equipoGestorId !== equipoId || !player.data.equipos?.some((entry) => entry.equipoId === equipoId))) content = <ErrorState message="Este perfil no puede editarse desde el equipo" />
  else return <View style={{ flex: 1, backgroundColor: palette.black }}><PlayerProfileForm key={`${session.user.id}:${equipoId}:${jugadorId ?? "new"}`} equipoId={equipoId} initialJugador={player.data ?? null} /></View>
  return <View style={{ flex: 1, backgroundColor: palette.black }}><CustomHeader title="Jugador del equipo" />{content}</View>
}
