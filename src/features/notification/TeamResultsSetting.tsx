import { ActivityIndicator, Switch, Text, TouchableOpacity, View } from "react-native"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Fonts, Gap, usePalette } from "@/constants/theme"
import { authClient } from "@/infrastructure/auth/client"
import { useToast } from "@/shared/components/Toast"
import { notificationSubscriptionApi } from "./api/notificationSubscription"

export default function TeamResultsSetting() {
  const palette = usePalette()
  const toast = useToast()
  const client = useQueryClient()
  const { data: session } = authClient.useSession()
  const userId = session?.user.id
  const queryKey = ["notification-team-results", userId]
  const preference = useQuery({
    queryKey, queryFn: notificationSubscriptionApi.teamResults, enabled: !!userId, retry: false,
  })
  const save = useMutation({
    mutationFn: notificationSubscriptionApi.setTeamResults,
    onSuccess: (value) => client.setQueryData(queryKey, value),
    onError: () => {
      toast.error("No se pudo guardar la preferencia de resultados.")
      void client.invalidateQueries({ queryKey })
    },
  })
  if (!userId || (preference.error as { response?: { status?: number } } | null)?.response?.status === 404) return null
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.md }}>
      <View style={{ flex: 1, gap: Gap.micro }}>
        <Text style={{ color: palette.text, fontSize: 15, fontFamily: Fonts.semiBold }}>Resultados de mis equipos</Text>
        <Text style={{ color: palette.textSecondary, fontSize: 13, lineHeight: 19, fontFamily: Fonts.sans }}>
          Recibe avisos cuando se registre, corrija o retire un resultado de tus equipos.
        </Text>
      </View>
      {preference.isError ? (
        <TouchableOpacity accessibilityRole="button" onPress={() => void preference.refetch()} style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: palette.cyan }}>Reintentar</Text>
        </TouchableOpacity>
      ) : preference.data === undefined ? <ActivityIndicator color={palette.cyan} /> : (
        <Switch accessibilityLabel="Resultados de mis equipos" value={preference.data}
          disabled={save.isPending || preference.isFetching} onValueChange={(value) => save.mutate(value)}
          trackColor={{ false: palette.surfaceLight, true: palette.cyanDark }}
          thumbColor={preference.data ? palette.cyan : palette.textMuted} ios_backgroundColor={palette.surfaceLight} />
      )}
    </View>
  )
}
