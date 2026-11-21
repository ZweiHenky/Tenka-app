import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { ActivityIndicator, Pressable, Text, View } from "react-native"
import { Fonts, Gap, Pad, usePalette } from "@/constants/theme"
import CustomHeader from "@/shared/components/CustomHeader"
import PullToRefresh from "@/shared/components/PullToRefresh"
import { useAccountQuota } from "@/features/users/hooks/useAccountQuota"
import { authClient } from "@/infrastructure/auth/client"
import AdFreeSubscriptionCard from "@/features/billing/components/AdFreeSubscriptionCard"

export default function BillingScreen() {
  const Palette = usePalette()
  const insets = useSafeAreaInsets()
  const { data: session } = authClient.useSession()
  const quotaQuery = useAccountQuota(session?.user.id)
  const client = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const refresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([
        quotaQuery.refetch(),
        client.invalidateQueries({ queryKey: ["billing", "ad-free"] }),
        client.invalidateQueries({ queryKey: ["billing", "ad-free-price"] }),
      ])
    } finally { setRefreshing(false) }
  }

  return (
    <View style={{ flex: 1, backgroundColor: Palette.black }}>
      <CustomHeader title="Planes y facturación" />
      <PullToRefresh refreshing={refreshing} onRefresh={() => { void refresh() }}>
        <View style={{ padding: Pad.base, paddingBottom: Pad.base + insets.bottom, gap: Gap.base }}>
          {quotaQuery.isLoading ? <ActivityIndicator color={Palette.cyan} accessibilityLabel="Consultando tu cuenta" />
            : quotaQuery.isError && !quotaQuery.data ? <View style={{ gap: Gap.sm }}>
              <Text selectable style={{ color: Palette.textSecondary, fontFamily: Fonts.sans }}>No pudimos consultar tu cuenta.</Text>
              <Pressable accessibilityRole="button" onPress={() => { void refresh() }} style={{ minHeight: 48, justifyContent: "center" }}>
                <Text style={{ color: Palette.cyan, fontFamily: Fonts.semiBold }}>Reintentar</Text>
              </Pressable>
            </View>
              : <AdFreeSubscriptionCard userId={session?.user.id} organizer={quotaQuery.data?.role === "LIGA"} />}
        </View>
      </PullToRefresh>
    </View>
  )
}
