import "../../global.css"
import { useEffect, useMemo } from "react"
import { Pressable, Text, TextInput, View } from "react-native"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { KeyboardProvider } from "react-native-keyboard-controller"
import { Stack, type ErrorBoundaryProps } from "expo-router"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet"
import { TourGuideProvider } from "@wrack/react-native-tour-guide"
import ManagedTourOverlay from "@/shared/components/ManagedTourOverlay"
import * as SplashScreen from "expo-splash-screen"
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter"
import { Sora_600SemiBold, Sora_700Bold } from "@expo-google-fonts/sora"
import { SpaceGrotesk_600SemiBold } from "@expo-google-fonts/space-grotesk"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Fonts, usePalette, useAppTheme } from "@/constants/theme"
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { useThemeStore } from "@/stores/themeStore"
import { ToastProvider } from "@/shared/components/Toast"
import { NotificationBootstrap } from "@/infrastructure/notifications/NotificationBootstrap"
import { BillingBootstrap } from "@/infrastructure/billing/BillingBootstrap"
import { SubscriptionProvider } from "@/features/billing/SubscriptionProvider"
import { PlatformBootstrap } from "@/infrastructure/platform/PlatformBootstrap"
import { AdsProvider } from "@/features/ads/AdsProvider"
import { NotificationPermissionProvider } from "@/features/notification/NotificationPermissionProvider"

export const unstable_settings = {
  initialRouteName: "(drawer)",
}

SplashScreen.preventAutoHideAsync()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        const status = (error as { response?: { status?: number } })?.response?.status
        return failureCount < 1 && (status === undefined || status >= 500)
      },
    },
  },
})

/**
 * El primer componente del `componentStack`, que es el que realmente falló.
 *
 * Sin esto la pantalla solo mostraba el mensaje, y averiguar qué componente reventó en un build
 * instalado exigía conectar el teléfono y leer `adb logcat`. El dato ya viaja en el error.
 */
function componenteQueFallo(error: unknown): string | null {
  const stack = (error as { componentStack?: string })?.componentStack
  const despuesDelPrimerAt = stack?.split("at ")[1]
  return despuesDelPrimerAt?.split(" ")[0]?.trim() || null
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const Palette = usePalette()
  const componente = componenteQueFallo(error)
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: Palette.black, paddingHorizontal: 32 }}>
      <Text style={{ textAlign: "center", fontSize: 24, fontWeight: "700", color: Palette.text }}>Algo salió mal</Text>
      <Text style={{ marginTop: 12, textAlign: "center", color: Palette.textSecondary }}>{error.message}</Text>
      {componente ? (
        <Text selectable style={{ marginTop: 8, fontSize: 12, color: Palette.textMuted }}>en {componente}</Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        style={{ marginTop: 24, borderRadius: 12, backgroundColor: Palette.cyan, paddingHorizontal: 24, paddingVertical: 12 }}
        onPress={retry}
      >
        <Text style={{ fontWeight: "600", color: Palette.onAccent }}>Intentar de nuevo</Text>
      </Pressable>
    </View>
  )
}

export default function RootLayout() {
  const Palette = usePalette()
  const theme = useAppTheme()
  const hydrated = useThemeStore((state) => state.hasHydrated)
  const navigationTheme = useMemo(() => ({
    ...(theme === "dark" ? DarkTheme : DefaultTheme),
    colors: { ...(theme === "dark" ? DarkTheme.colors : DefaultTheme.colors), primary: Palette.cyan, background: Palette.black,
      card: Palette.surface, text: Palette.text, border: Palette.border, notification: Palette.danger },
  }), [Palette, theme])
  const insets = useSafeAreaInsets()
  const [loaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Sora_600SemiBold,
    Sora_700Bold,
    SpaceGrotesk_600SemiBold,
  })

  useEffect(() => {
    if (!loaded || !hydrated) return
    const T = Text as any
    const TI = TextInput as any
    T.defaultProps = { ...T.defaultProps, style: { fontFamily: Fonts.sans } }
    TI.defaultProps = { ...TI.defaultProps, style: { fontFamily: Fonts.sans } }
    SplashScreen.hideAsync()
  }, [loaded, hydrated])

  if (!loaded || !hydrated) return null

  return (
    <ThemeProvider value={navigationTheme}>
    <StatusBar style={theme === "light" ? "dark" : "light"} />
    <GestureHandlerRootView style={{ flex: 1, paddingBottom: insets.bottom, backgroundColor: Palette.black }}>
      <TourGuideProvider>
      <ToastProvider>
        <QueryClientProvider client={queryClient}>
          <KeyboardProvider>
          <BottomSheetModalProvider>
            <AdsProvider>
            <NotificationPermissionProvider>
            <SubscriptionProvider>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Palette.black } }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="(drawer)" />
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="(public)" />
            </Stack>
            </SubscriptionProvider>
            <NotificationBootstrap />
            <BillingBootstrap />
            <PlatformBootstrap />
            </NotificationPermissionProvider>
            </AdsProvider>
          </BottomSheetModalProvider>
          <ManagedTourOverlay />
          </KeyboardProvider>
        </QueryClientProvider>
      </ToastProvider>
      </TourGuideProvider>
    </GestureHandlerRootView>
    </ThemeProvider>
  )
}
