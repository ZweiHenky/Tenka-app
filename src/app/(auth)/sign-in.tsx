import { useEffect, useMemo, useState } from "react"
import { View, Text, TouchableOpacity, ActivityIndicator, Image } from "react-native"
import { router } from "expo-router"
import { usePalette } from "@/constants/theme"
import { createSignInStyles } from "@/features/auth/screens/SignIn.styles"
import { authClient } from "@/infrastructure/auth/client"
import { getAuthErrorMessage } from "@/infrastructure/auth/errors"
import { isAppleSignInCancelled, signInWithApple } from "@/infrastructure/auth/apple-sign-in"
import { useToast } from "@/shared/components/Toast"
import ErrorState from "@/shared/components/ErrorState"
import { Ionicons } from "@expo/vector-icons"
import GoogleLogo from "@/features/auth/components/google-logo"
import { nativePresentation, NativePresentationBusyError } from "@/shared/utils/native-presentation"
import { useNativePresentation } from "@/shared/hooks/useNativePresentation"

export default function SignInScreen() {
  const Palette = usePalette()
  const styles = useMemo(() => createSignInStyles(Palette), [Palette])
  const [signingInProvider, setSigningInProvider] = useState<"google" | "apple" | null>(null)
  const isSigningIn = signingInProvider !== null
  const [signInError, setSignInError] = useState<string | null>(null)
  const { data: session, error: sessionError, isPending, refetch: refetchSession } = authClient.useSession()
  const toast = useToast()
  const nativeWindow = useNativePresentation()
  const presentationBlocked = isSigningIn || !!nativeWindow

  useEffect(() => {
    if (session) {
      router.replace("/(drawer)")
    }
  }, [session])

  if (isPending) {
    return (
      <View style={[styles.screen, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator color={Palette.cyan} size="large" />
      </View>
    )
  }

  if (sessionError && !session) {
    return <ErrorState message={getAuthErrorMessage(sessionError, "No se pudo verificar tu sesión.")} onRetry={() => { void refetchSession() }} fullScreen />
  }

  if (session) {
    return null
  }

  const handleGoogle = async () => {
    if (isSigningIn) return
    setSignInError(null)
    setSigningInProvider("google")
    try {
      const { error } = await nativePresentation.run("authentication", () => authClient.signIn.social({
        provider: "google",
        callbackURL: "/(drawer)",
      }))
      if (error) toast.error(getAuthErrorMessage(error, "No se pudo iniciar sesión con Google."))
    } catch (error) {
      if (error instanceof NativePresentationBusyError) toast.info(error.message)
      else toast.error(getAuthErrorMessage(error, "No se pudo iniciar sesión con Google."))
    } finally {
      setSigningInProvider(null)
    }
  }

  const handleApple = async () => {
    if (isSigningIn) return
    setSignInError(null)
    setSigningInProvider("apple")
    try {
      await nativePresentation.run("authentication", signInWithApple)
      await refetchSession()
    } catch (error) {
      if (error instanceof NativePresentationBusyError) {
        toast.info(error.message)
      } else if (isAppleSignInCancelled(error)) {
        toast.info("Se canceló el inicio de sesión con Apple.")
      } else {
        const message = getAuthErrorMessage(error, "No se pudo iniciar sesión con Apple. Inténtalo de nuevo.")
        setSignInError(message)
        toast.error(message)
      }
    } finally {
      setSigningInProvider(null)
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Image
          source={require("@/assets/images/icon-horizontal.png")}
          style={styles.logoHorizontal}
          resizeMode="contain"
        />

        <View style={styles.brandDividerRow}>
          <View style={styles.brandDot} />
          <View style={styles.divider} />
        </View>

        <Text style={styles.description}>
          La plataforma que transforma la forma de gestionar ligas deportivas.
        </Text>
      </View>

      <View style={styles.buttons}>
        <Text style={styles.signInLabel}>Inicia sesión</Text>
        <View style={styles.providerRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Continuar con Google" accessibilityState={{ disabled: presentationBlocked, busy: signingInProvider === "google" }} onPress={handleGoogle} style={[styles.providerButton, presentationBlocked && { opacity: 0.6 }]} activeOpacity={0.65} disabled={presentationBlocked}>
            {signingInProvider === "google" ? (
              <ActivityIndicator color={Palette.cyan} size="small" />
            ) : (
              <View style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}>
                <GoogleLogo size={28} />
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Continuar con Apple" accessibilityState={{ disabled: presentationBlocked, busy: signingInProvider === "apple" }} onPress={handleApple} style={[styles.providerButton, presentationBlocked && { opacity: 0.6 }]} activeOpacity={0.65} disabled={presentationBlocked}>
            {signingInProvider === "apple" ? (
              <ActivityIndicator color={Palette.text} size="small" />
            ) : (
              <View style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="logo-apple" size={28} color={Palette.text} accessible={false} />
              </View>
            )}
          </TouchableOpacity>
        </View>
        {signInError ? <Text selectable accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: Palette.danger, textAlign: "center" }}>{signInError}</Text> : null}
      </View>

      <View style={styles.footer}>
        <View style={styles.footerDivider} />
        <Text style={styles.footerText}>Deportes · Ligas · Estadísticas</Text>
      </View>
    </View>
  )
}
