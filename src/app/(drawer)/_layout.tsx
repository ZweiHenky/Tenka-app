import { Drawer, DrawerContentScrollView } from "expo-router/drawer"
import { router, usePathname, type Href } from "expo-router"
import { ActivityIndicator, Text, View, TouchableOpacity, Image } from "react-native"
import { useMemo, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { MaterialIcons } from "@expo/vector-icons"
import { usePalette } from "@/constants/theme"
import { createDrawerStyles } from "@/constants/drawer.styles"
import ThemeSelector from "@/shared/components/ThemeSelector"
import { authClient } from "@/infrastructure/auth/client"
import { getAuthErrorMessage } from "@/infrastructure/auth/errors"
import { useToast } from "@/shared/components/Toast"
import { waitForIdle } from "@/shared/utils/wait-for-idle"
import ErrorState from "@/shared/components/ErrorState"

type DrawerRoute = "index" | "my-profile" | "team" | "leagues" | "account" | "settings" | "support"

const drawerHrefs: Record<DrawerRoute, Href> = {
  index: "/(drawer)",
  "my-profile": "/(drawer)/my-profile",
  team: "/(drawer)/team",
  leagues: "/(drawer)/leagues",
  account: "/(drawer)/account",
  settings: "/(drawer)/settings" as Href,
  support: "/(drawer)/support",
}

function routeMatches(route: string, pathname: string): boolean {
  if (route === "index") return pathname === "/"
  if (route === "my-profile") return pathname.startsWith("/my-profile")
  if (route === "leagues") return pathname.startsWith("/leagues")
  if (route === "team") return pathname.startsWith("/team")
  if (route === "account") return pathname.startsWith("/account")
  if (route === "settings") return pathname.startsWith("/settings")
  if (route === "support") return pathname.startsWith("/support")
  return false
}

function CustomDrawerContent(props: any) {
  const Palette = usePalette()
  const styles = useMemo(() => createDrawerStyles(Palette), [Palette])
  const { data: session, error: sessionError, isPending, refetch: refetchSession } = authClient.useSession()
  const user = session?.user
  const pathname = usePathname()
  const { navigation } = props
  const [signingOut, setSigningOut] = useState(false)
  const queryClient = useQueryClient()
  const toast = useToast()

  if (isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator color={Palette.cyan} size="large" />
      </View>
    )
  }

  if (sessionError && !user) {
    return <ErrorState message={getAuthErrorMessage(sessionError, "No se pudo verificar tu sesión.")} onRetry={() => { void refetchSession() }} fullScreen />
  }

  const items: { label: string; route: DrawerRoute }[] = [
    { label: "Inicio", route: "index" },
  ]

  if (user) {
    items.push({ label: "Mi perfil", route: "my-profile" })
  }

  items.push(
    { label: "Mis equipos", route: "team" },
    { label: "Mis ligas", route: "leagues" },
  )

  if (user) {
    items.push({ label: "Cuenta", route: "account" })
  }

  items.push(
    { label: "Configuración", route: "settings" },
    { label: "Ayuda", route: "support" },
  )

  const routeIcons: Record<string, keyof typeof MaterialIcons.glyphMap> = {
    index: "home",
    "my-profile": "person",
    team: "groups",
    leagues: "emoji-events",
    account: "manage-accounts",
    settings: "settings",
    support: "help-outline",
  }

  const handleFooterPress = async () => {
    if (user) {
      setSigningOut(true)
      try {
        navigation.closeDrawer()
        router.replace("/(drawer)")
        await waitForIdle()

        const { error } = await authClient.signOut()
        if (error) {
          toast.error(getAuthErrorMessage(error, "No se pudo cerrar la sesión."))
          return
        }
        queryClient.clear()
      } catch (error) {
        toast.error(getAuthErrorMessage(error, "No se pudo cerrar la sesión."))
      } finally {
        setSigningOut(false)
      }
    } else {
      navigation.closeDrawer()
      router.push("/(auth)/sign-in")
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: Palette.black }}>
      <DrawerContentScrollView {...props} style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.brand}>TENKA</Text>
          <View style={styles.brandDivider} />
          <Text style={styles.brandSub}>Sistema de competencias</Text>
        </View>

        <View style={styles.navSection}>
          {items.map((item) => {
            const focused = routeMatches(item.route, pathname)
            return (
              <TouchableOpacity
                key={item.route}
                accessibilityRole="button"
                accessibilityState={{ selected: focused }}
                onPress={() => {
                  if (focused) {
                    router.dismissTo(drawerHrefs[item.route])
                  } else {
                    navigation.navigate(item.route)
                  }
                  navigation.closeDrawer()
                }}
                style={[styles.itemContainer, focused && styles.itemContainerFocused]}
              >
                <MaterialIcons name={routeIcons[item.route]} size={20} color={focused ? Palette.cyan : Palette.textMuted} />
                <Text style={{ flexShrink: 1, color: focused ? Palette.text : Palette.textSecondary, fontSize: 14, fontWeight: focused ? "600" : "500" }}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            )
          })}
        </View>

        <View style={styles.divider} />

        <TouchableOpacity accessibilityRole="button" onPress={handleFooterPress} disabled={signingOut}
          style={[styles.signInContainer, !user && styles.signedOutAction, signingOut && { opacity: 0.5 }]}>
          {signingOut ? <ActivityIndicator size="small" color={Palette.textMuted} />
            : <MaterialIcons name={user ? "logout" : "login"} size={18} color={user ? Palette.textMuted : Palette.cyan} />}
          <Text style={{ color: user ? Palette.textSecondary : Palette.cyan, fontSize: 13, fontWeight: "500" }}>
            {user ? "Cerrar sesión" : "Iniciar sesión"}
          </Text>
        </TouchableOpacity>
        <View style={styles.footerSpacing} />
        <View style={styles.footer}>
          <ThemeSelector compact />
          <View style={styles.footerBrandRow}>
            <Image source={require("@/assets/images/icon.png")} style={styles.footerLogo} resizeMode="contain" />
            <Text style={styles.footerVersion}>v1.0.0</Text>
          </View>
        </View>
      </DrawerContentScrollView>
    </View>
  )
}

export default function DrawerLayout() {
  const Palette = usePalette()
  return (
    <Drawer
      backBehavior="history"
      drawerContent={(props) => <CustomDrawerContent {...props} />}
      screenOptions={{
        drawerStyle: { width: 260 },
        headerShown: false,
        headerTitleAlign: "left",
        headerStyle: { backgroundColor: Palette.black, elevation: 0, shadowOpacity: 0 },
        headerTintColor: Palette.text,
        headerTitleStyle: { fontWeight: "700", color: Palette.text },
      }}
    >
      <Drawer.Screen name="index" options={{ title: "Tenka" }} />
      <Drawer.Screen name="my-profile" options={{ title: "Mi perfil", popToTopOnBlur: true }} />
      <Drawer.Screen name="team" options={{ title: "Mis equipos", popToTopOnBlur: true }} />
      <Drawer.Screen name="leagues" options={{ title: "Mis ligas", popToTopOnBlur: true }} />
      <Drawer.Screen name="account" options={{ title: "Cuenta", popToTopOnBlur: true }} />
      <Drawer.Screen name="settings" options={{ title: "Configuración", popToTopOnBlur: true }} />
      <Drawer.Screen name="support" options={{ title: "Ayuda" }} />
    </Drawer>
  )
}
