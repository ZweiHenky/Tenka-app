import { useState, useCallback, useMemo, useRef, useEffect } from "react"
import { View, BackHandler, Keyboard } from "react-native"
import { KeyboardAwareScrollView } from "react-native-keyboard-controller"
import { useLocalSearchParams, router, useNavigation } from "expo-router"
import type { NavigationAction } from "expo-router/build/react-navigation"
import * as ImagePicker from "expo-image-picker"
import { Pad, Gap, usePalette, MaxContentWidth } from "@/constants/theme"
import FormTextField from "@/shared/components/FormTextField"
import FormSection from "@/shared/components/FormSection"
import FormImagePicker from "@/shared/components/FormImagePicker"
import FormSaveBar from "@/shared/components/FormSaveBar"
import { useTeam, useCreateTeam, useUpdateTeam } from "@/features/team/hooks/useTeams"
import { uploadToCloudinary } from "@/infrastructure/cloudinary/upload"
import { api } from "@/infrastructure/api/client"
import { useToast } from "@/shared/components/Toast"
import CustomHeader from "@/shared/components/CustomHeader"
import LoadingScreen from "@/shared/components/LoadingScreen"
import ErrorState from "@/shared/components/ErrorState"
import { AuthGate } from "@/shared/components/AuthGate"
import ConfirmationModal from "@/shared/components/ConfirmationModal"
import { authClient } from "@/infrastructure/auth/client"
import { canCreateTeam, type UserRole } from "@/domain/interfaces/user"
import { useAccountQuota } from "@/features/users/hooks/useAccountQuota"
import { quotaExhaustedMessage, quotaIsExhausted } from "@/features/users/quota"
import { useAds } from "@/features/ads/context"

interface FormState {
  nombre: string
  logo: string
}

interface FormContentProps {
  teamId: string | null
  userId: string
  isEdit: boolean
  team: { id: string; nombre: string; logo: string | null }
}

function TeamFormContent({ teamId, userId, isEdit, team }: FormContentProps) {
  const { opportunity } = useAds()
  const Palette = usePalette()
  const toast = useToast()
  const createTeam = useCreateTeam(userId)
  const updateTeam = useUpdateTeam(userId)

  const [form, setForm] = useState<FormState>(() => ({
    nombre: isEdit ? team.nombre : "",
    logo: isEdit ? (team.logo || "") : "",
  }))
  const [pickedLogo, setPickedLogo] = useState<{ uri: string; fileSize: number | null; mimeType: string | null } | null>(null)
  const [saving, setSaving] = useState(false)
  const [footerHeight, setFooterHeight] = useState(88)
  const [nombreError, setNombreError] = useState("")
  const [showDiscard, setShowDiscard] = useState(false)
  const navigation = useNavigation()
  const pendingActionRef = useRef<NavigationAction | null>(null)
  const allowLeaveRef = useRef(false)
  const savingRef = useRef(false)

  const dirty = useMemo(() => {
    return form.nombre !== (isEdit ? team.nombre : "") || form.logo !== (isEdit ? (team.logo || "") : "") || !!pickedLogo
  }, [form, isEdit, team, pickedLogo])

  const pickLogo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) { toast.error("Se necesita acceso a la galería"); return }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    })
    if (!result.canceled && result.assets[0]) {
      setPickedLogo({ uri: result.assets[0].uri, fileSize: result.assets[0].fileSize ?? null, mimeType: result.assets[0].mimeType ?? null })
    }
  }

  const handleSave = async () => {
    if (savingRef.current) return
    if (!form.nombre.trim()) { setNombreError("El nombre del equipo es obligatorio"); return }

    let logoAssetId = ""
    savingRef.current = true
    setSaving(true)
    try {
      if (pickedLogo) {
        const { mediaAssetId } = await uploadToCloudinary(pickedLogo.uri, "TEAM_LOGO", { fileSize: pickedLogo.fileSize, mimeType: pickedLogo.mimeType })
        logoAssetId = mediaAssetId
      }
      if (isEdit) {
        await updateTeam.mutateAsync({ id: teamId!, data: { nombre: form.nombre.trim(), logoAssetId: logoAssetId || undefined } })
        toast.success("Cambios guardados")
      } else {
        await createTeam.mutateAsync({ nombre: form.nombre.trim(), logoAssetId: logoAssetId || undefined })
        toast.success("Equipo creado")
      }
      allowLeaveRef.current = true
      setSaving(false)
      Keyboard.dismiss()
      await opportunity("management-success")
      router.back()
    } catch (e: any) {
      if (logoAssetId) { await api.post(`/api/media/${logoAssetId}/abandon`).catch(() => undefined) }
      toast.error(e.message || "Error al guardar")
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const handleBack = useCallback(() => {
    if (dirty) {
      setShowDiscard(true)
    } else {
      router.back()
    }
  }, [dirty])

  useEffect(() => {
    const sub = navigation.addListener("beforeRemove", (e) => {
      if (allowLeaveRef.current || !dirty) return
      e.preventDefault()
      pendingActionRef.current = e.data.action
      setShowDiscard(true)
    })
    return sub
  }, [navigation, dirty])

  useEffect(() => {
    if (!dirty) return
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setShowDiscard(true)
      return true
    })
    return () => sub.remove()
  }, [dirty])

  return (
    <View style={{ flex: 1, backgroundColor: Palette.black }}>
      <CustomHeader title={isEdit ? "Editar equipo" : "Nuevo equipo"} onBack={handleBack} />
      <KeyboardAwareScrollView
        keyboardShouldPersistTaps="handled"
        bottomOffset={footerHeight + Pad.base}
        contentContainerStyle={{ padding: Pad.base, paddingBottom: footerHeight + Pad.xl, alignItems: "center" }}
      >
        <View style={{ width: "100%", maxWidth: MaxContentWidth, gap: Gap.lg }}>
          <FormImagePicker uri={pickedLogo?.uri ?? form.logo} label={pickedLogo?.uri || form.logo ? "Cambiar logo" : "Agregar logo del equipo"} hint="Opcional · 200 × 200 px, PNG o WebP." onPress={pickLogo} disabled={saving} icon="shield" />
          <FormSection title="Datos del equipo" hint="Dale una identidad a tu plantilla." icon="groups">
            <FormTextField label="Nombre del equipo *" icon="shield" placeholder="Ej. Dragones FC" value={form.nombre} onChangeText={(nombre) => { setForm((previous) => ({ ...previous, nombre })); setNombreError("") }} editable={!saving} maxLength={20} error={nombreError} counter={`${form.nombre.length}/20`} returnKeyType="done" onSubmitEditing={handleSave} />
          </FormSection>
        </View>
      </KeyboardAwareScrollView>
      <FormSaveBar label={isEdit ? "Guardar cambios" : "Crear equipo"} saving={saving} onSave={handleSave} onHeightChange={setFooterHeight} />
      <ConfirmationModal
        visible={showDiscard}
        title="Descartar cambios"
        message="¿Seguro que quieres salir? Los cambios no guardados se perderán."
        confirmLabel="Salir"
        cancelLabel="Seguir editando"
        variant="danger"
        onConfirm={() => {
          const action = pendingActionRef.current
          pendingActionRef.current = null
          allowLeaveRef.current = true
          setShowDiscard(false)
          requestAnimationFrame(() => {
            if (action) navigation.dispatch(action)
            else router.back()
          })
        }}
        onClose={() => {
          pendingActionRef.current = null
          setShowDiscard(false)
        }}
      />
    </View>
  )
}

export default function TeamFormScreen() {
  const Palette = usePalette()
  const raw = useLocalSearchParams<{ teamId?: string }>()
  const teamId = Array.isArray(raw.teamId) ? raw.teamId[0] : raw.teamId
  const isEdit = Boolean(teamId)
  const { data: session } = authClient.useSession()
  const canCreate = canCreateTeam((session?.user as { rol?: UserRole } | undefined)?.rol)
  const { data: quota, isLoading: quotaLoading } = useAccountQuota(session?.user?.id, !isEdit)

  const { data: team, isLoading, error } = useTeam(teamId ?? undefined)

  if (isEdit && isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title="Editar equipo" />
        <LoadingScreen />
      </View>
    )
  }

  if (isEdit && error) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title="Error" onBack={() => router.back()} />
        <ErrorState message={(error as Error).message} fullScreen />
      </View>
    )
  }

  if (isEdit && !team) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title="Editar equipo" onBack={() => router.back()} />
        <LoadingScreen />
      </View>
    )
  }

  if (!isEdit && session?.user && !canCreate) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title="Nuevo equipo" onBack={() => router.back()} />
        <ErrorState message="No tienes permisos para crear equipos" fullScreen />
      </View>
    )
  }

  if (!isEdit && quotaLoading) {
    return <LoadingScreen />
  }

  if (!isEdit && quotaIsExhausted(quota, "teams")) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title="Nuevo equipo" onBack={() => router.back()} />
        <ErrorState message={quotaExhaustedMessage("teams")} fullScreen />
      </View>
    )
  }

  return (
    <AuthGate>
      <TeamFormContent
        key={isEdit ? teamId : "create"}
        teamId={teamId ?? null}
        userId={session?.user?.id ?? ""}
        isEdit={isEdit}
        team={team!}
      />
    </AuthGate>
  )
}
