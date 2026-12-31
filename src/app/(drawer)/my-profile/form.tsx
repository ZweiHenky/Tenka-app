import { View } from "react-native"
import { usePalette } from "@/constants/theme"
import { authClient } from "@/infrastructure/auth/client"
import { useMyProfile } from "@/features/jugador/hooks/useJugadores"
import PlayerProfileForm from "@/features/jugador/components/PlayerProfileForm"
import LoadingScreen from "@/shared/components/LoadingScreen"
import ErrorState from "@/shared/components/ErrorState"

export default function MyProfileFormScreen() {
  const palette = usePalette()
  const { data: session, isPending } = authClient.useSession()
  const profile = useMyProfile(!isPending && !!session?.user)
  return <View style={{ flex: 1, backgroundColor: palette.black }}>
    {isPending || profile.isLoading ? <LoadingScreen />
      : !session?.user ? <ErrorState message="Inicia sesión para crear tu perfil" />
        : profile.error ? <ErrorState message="No se pudo consultar tu perfil" onRetry={() => profile.refetch()} />
          : <PlayerProfileForm key={session.user.id} initialJugador={profile.data ?? null} />}
  </View>
}
