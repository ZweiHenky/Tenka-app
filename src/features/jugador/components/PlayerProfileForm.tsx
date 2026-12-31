import { useEffect, useRef, useState } from "react"
import { View, Text, TextInput, BackHandler, Keyboard, useWindowDimensions } from "react-native"
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from "react-native-keyboard-controller"
import { router, useNavigation } from "expo-router"
import * as ImagePicker from "expo-image-picker"
import { MaterialIcons } from "@expo/vector-icons"
import { Radius, Pad, Gap, usePalette, MaxContentWidth } from "@/constants/theme"
import { useCreateMyProfile, useUpdateMyProfile, useCreateJugador, useUpdateJugador } from "@/features/jugador/hooks/useJugadores"
import { POSICIONES_JUGADOR, type Jugador, type PosicionJugador } from "@/domain/interfaces/player"
import { uploadToCloudinary } from "@/infrastructure/cloudinary/upload"
import { api } from "@/infrastructure/api/client"
import { useToast } from "@/shared/components/Toast"
import { SelectField } from "@/shared/components/SelectField"
import CustomHeader from "@/shared/components/CustomHeader"
import ConfirmationModal from "@/shared/components/ConfirmationModal"
import FormSaveBar from "@/shared/components/FormSaveBar"
import FormTextField from "@/shared/components/FormTextField"
import FormSection from "@/shared/components/FormSection"
import FormImagePicker from "@/shared/components/FormImagePicker"
import { FormType as type } from "@/constants/forms"
import { parseDorsal } from "@/features/jugador/utils/dorsal"
import { needsPhone, normalizedPhone } from "@/features/jugador/utils/player-phone"

const options = POSICIONES_JUGADOR.map((p) => ({ id: p.id, nombre: p.nombre }))
type FieldName = "nombre" | "posicion" | "edad" | "telefono" | "photo" | "dorsal"
type FieldErrors = Partial<Record<FieldName, string>>

export default function PlayerProfileForm({ initialJugador, equipoId }: { initialJugador: Jugador | null; equipoId?: string }) {
  // Cache updates after saving must not remount the native form or switch its
  // create/edit mode while its original save handler is still navigating back.
  const [jugador] = useState(initialJugador)
  const palette = usePalette()
  const toast = useToast()
  const navigation = useNavigation()
  const create = useCreateMyProfile()
  const update = useUpdateMyProfile()
  const createTeamPlayer = useCreateJugador()
  const updateTeamPlayer = useUpdateJugador()
  const initialDorsal = jugador?.equipos?.find((entry) => entry.equipoId === equipoId)?.dorsal
  const [dorsal, setDorsal] = useState(initialDorsal != null ? String(initialDorsal) : "")
  const [nombre, setNombre] = useState(jugador?.nombre ?? "")
  const [posicion, setPosicion] = useState(jugador?.posicion ?? "")
  const [edad, setEdad] = useState(jugador?.edad != null ? String(jugador.edad) : "")
  const [telefono, setTelefono] = useState("")
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [pickingPhoto, setPickingPhoto] = useState(false)
  const [saveBarHeight, setSaveBarHeight] = useState(88)
  const [discard, setDiscard] = useState(false)
  const { width } = useWindowDimensions()
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null)
  const nameRef = useRef<TextInput>(null)
  const ageRef = useRef<TextInput>(null)
  const telefonoRef = useRef<TextInput>(null)
  const dorsalRef = useRef<TextInput>(null)
  const savingRef = useRef(false)
  const allowLeave = useRef(false)
  const pendingAction = useRef<Parameters<typeof navigation.dispatch>[0] | null>(null)
  const needsTelefono = !jugador || needsPhone(jugador)
  const dirty = nombre !== (jugador?.nombre ?? "") || posicion !== (jugador?.posicion ?? "") || edad !== (jugador?.edad != null ? String(jugador.edad) : "") || !!telefono || !!photo || (!!equipoId && dorsal !== (initialDorsal != null ? String(initialDorsal) : ""))
  const photoUri = photo?.uri ?? jugador?.foto
  const clearFieldError = (field: FieldName) => setFieldErrors((current) => ({ ...current, [field]: undefined }))

  useEffect(() => navigation.addListener("beforeRemove", (event) => {
    if (allowLeave.current) return
    if (!dirty && !saving) return
    event.preventDefault()
    if (saving) return
    pendingAction.current = event.data.action
    setDiscard(true)
  }), [navigation, dirty, saving])

  useEffect(() => {
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      if (saving) return true
      if (!dirty) return false
      setDiscard(true)
      return true
    })
    return () => handler.remove()
  }, [dirty, saving])

  const pickPhoto = async () => {
    if (savingRef.current || pickingPhoto) return
    setPickingPhoto(true)
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!permission.granted) { setFieldErrors((current) => ({ ...current, photo: "Permite el acceso a la galería para seleccionar tu foto" })); return }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.8 })
      if (!result.canceled && result.assets[0]) { setPhoto(result.assets[0]); clearFieldError("photo") }
    } catch {
      setFieldErrors((current) => ({ ...current, photo: "No se pudo abrir la galería. Intenta de nuevo." }))
    } finally { setPickingPhoto(false) }
  }

  const save = async () => {
    if (savingRef.current || pickingPhoto) return
    const errors: FieldErrors = {}
    if (nombre.trim().length < 3) errors.nombre = "Escribe tu nombre completo"
    if (!posicion) errors.posicion = "Selecciona una posición"
    if (needsTelefono && !normalizedPhone(telefono)) errors.telefono = "Escribe 10 dígitos para México o incluye el código internacional con +"
    if (!photoUri) errors.photo = "Agrega una fotografía clara de tu rostro"
    const dorsalNumber = parseDorsal(dorsal)
    if (equipoId && dorsalNumber === null) errors.dorsal = "Ingresa un dorsal entre 0 y 999"
    const age = edad.trim() ? Number(edad) : undefined
    if (age !== undefined && (!Number.isInteger(age) || age < 0 || age > 120)) errors.edad = "Ingresa una edad entre 0 y 120"
    setFieldErrors(errors)
    setError("")
    if (Object.keys(errors).length > 0) {
      if (errors.photo) { Keyboard.dismiss(); scrollRef.current?.scrollTo({ y: 0, animated: true }) }
      else if (errors.nombre) nameRef.current?.focus()
      else if (errors.posicion) { Keyboard.dismiss(); scrollRef.current?.scrollTo({ y: 0, animated: true }) }
      else if (errors.edad) ageRef.current?.focus()
      else if (errors.dorsal) dorsalRef.current?.focus()
      else if (errors.telefono) telefonoRef.current?.focus()
      return
    }
    let photoAssetId: string | undefined
    savingRef.current = true
    Keyboard.dismiss()
    setSaving(true)
    try {
      if (photo) photoAssetId = (await uploadToCloudinary(photo.uri, "PLAYER_PHOTO", { fileSize: photo.fileSize ?? null, mimeType: photo.mimeType ?? null })).mediaAssetId
      const data = { nombre: nombre.trim(), posicion: posicion as PosicionJugador, photoAssetId, edad: age, ...(needsTelefono && { telefono }) }
      if (equipoId) {
        if (jugador) await updateTeamPlayer.mutateAsync({ id: jugador.id, data: { ...data, equipoId, dorsal: dorsalNumber!, edad: age ?? null } })
        else await createTeamPlayer.mutateAsync({ ...data, telefono, equipoId, dorsal: dorsalNumber! })
      }
      else if (jugador) await update.mutateAsync({ ...data, edad: age ?? null })
      else await create.mutateAsync({ ...data, telefono })
      setTelefono("")
      allowLeave.current = true
      toast.success(jugador ? "Perfil actualizado" : equipoId ? "Jugador agregado al equipo" : "Perfil creado")
      router.back()
    } catch (e: any) {
      if (photoAssetId) await api.post(`/api/media/${photoAssetId}/abandon`).catch(() => undefined)
      const message = e.message || "No se pudo guardar. Tus cambios siguen aquí; intenta de nuevo."
      if (equipoId && /dorsal/i.test(message) && [409, 422].includes(e.response?.status)) {
        setFieldErrors((current) => ({ ...current, dorsal: message }))
        requestAnimationFrame(() => dorsalRef.current?.focus())
      } else if (needsTelefono && /tel[eé]fono/i.test(message) && [409, 422].includes(e.response?.status)) {
        setFieldErrors((current) => ({ ...current, telefono: message }))
        // Wait for the inputs to become editable again after the failed save.
        requestAnimationFrame(() => telefonoRef.current?.focus())
      } else setError(message)
    } finally { savingRef.current = false; setSaving(false) }
  }

  return <>
    <CustomHeader title={jugador ? "Editar perfil" : equipoId ? "Registrar jugador" : "Crear perfil"} onBack={() => { if (!saving) router.back() }} />
    <KeyboardAwareScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" bottomOffset={saveBarHeight + Pad.base} contentContainerStyle={{ paddingHorizontal: Pad.base, paddingTop: Pad.xl, paddingBottom: saveBarHeight + Pad.xl, alignItems: "center" }}>
      <View style={{ width: "100%", maxWidth: MaxContentWidth, gap: Gap.lg }}>
        <FormImagePicker uri={photoUri} label={photoUri ? "Cambiar foto" : "Agregar foto de perfil"} hint={equipoId ? "Una foto clara del rostro del jugador." : "Una foto clara para reconocerte en la cancha."} error={fieldErrors.photo} disabled={saving} busy={pickingPhoto} onPress={pickPhoto} icon="person-outline" />

        {equipoId ? <Text style={{ ...type.body, color: palette.textSecondary }}>Este perfil sin cuenta es exclusivo de este equipo. Para jugar en otros equipos, el jugador debe instalar la app, crear su cuenta y solicitar a soporte la vinculación de este perfil.</Text> : null}
        <FormSection title="Datos del jugador" hint={equipoId ? "Datos de la persona que estás registrando." : "Así aparecerás en tu equipo."} icon="sports-soccer">
          <View style={{ gap: Gap.sm }}>
            <FormTextField label="Nombre completo *" icon="person-outline" inputRef={nameRef} editable={!saving} value={nombre} placeholder="Nombre completo" onChangeText={(value) => { setNombre(value); clearFieldError("nombre") }} maxLength={150} autoCapitalize="words" autoComplete={equipoId ? "off" : "name"} returnKeyType="next" onSubmitEditing={() => ageRef.current?.focus()} error={fieldErrors.nombre} />
            <Text style={{ ...type.caption, color: palette.textMuted }}>Como aparece en tu identificación.</Text>
          </View>
          <View style={{ flexDirection: width >= 480 ? "row" : "column", gap: Gap.lg }}>
            <View style={{ flex: width >= 480 ? 2 : undefined }}>
              <SelectField label="Posición *" current={posicion} options={options} readOnly={saving} error={fieldErrors.posicion} onSelect={(value) => { if (!saving) { setPosicion(value as PosicionJugador); clearFieldError("posicion") } }} />
            </View>
            <View style={{ flex: width >= 480 ? 1 : undefined }}>
              <FormTextField label="Edad · Opcional" icon="cake" inputRef={ageRef} editable={!saving} value={edad} placeholder="Ej. 24" onChangeText={(value) => { setEdad(value); clearFieldError("edad") }} keyboardType="number-pad" maxLength={3} returnKeyType={needsTelefono ? "next" : "done"} onSubmitEditing={() => needsTelefono ? telefonoRef.current?.focus() : Keyboard.dismiss()} error={fieldErrors.edad} />
            </View>
          </View>
          {equipoId ? <FormTextField label="Dorsal en este equipo *" icon="tag" inputRef={dorsalRef} editable={!saving} value={dorsal} onChangeText={(value) => { setDorsal(value); clearFieldError("dorsal") }} keyboardType="number-pad" maxLength={3} placeholder="Ej. 10" error={fieldErrors.dorsal} /> : null}
        </FormSection>

        <FormSection title="Identidad" hint={equipoId ? "Teléfono y foto obligatorios para participar." : "Un solo perfil, en todos tus equipos."} accessory={
          <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.micro, paddingHorizontal: Pad.sm, paddingVertical: Pad.micro, borderRadius: Radius.full, backgroundColor: palette.cyan10 }}>
            <MaterialIcons name="lock-outline" size={14} color={palette.cyan} accessible={false} />
            <Text style={{ ...type.caption, color: palette.cyan }}>Privada</Text>
          </View>
        }>
          {needsTelefono ? <View style={{ gap: Gap.sm }}>
            <FormTextField label="Teléfono *" icon="phone" inputRef={telefonoRef} editable={!saving} value={telefono} placeholder="55 1234 5678" onChangeText={(text) => { setTelefono(text); clearFieldError("telefono") }} keyboardType="phone-pad" autoCorrect={false} autoComplete="off" maxLength={32} returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} error={fieldErrors.telefono} />
            <Text style={{ ...type.body, color: palette.textMuted }}>En México usa 10 dígitos. Para otros países incluye el prefijo con +. El número es privado y solo puede usarse en un perfil.</Text>
          </View> : <View style={{ gap: Gap.sm }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, backgroundColor: palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.base }}>
              <MaterialIcons name="lock-outline" size={22} color={palette.textSecondary} accessible={false} />
              <View style={{ flex: 1, gap: Gap.micro }}>
                <Text style={{ ...type.label, color: palette.text }}>Teléfono registrado</Text>
                <Text style={{ ...type.caption, color: palette.textMuted }}>Tus datos de identidad se mantienen privados.</Text>
              </View>
            </View>
            <Text style={{ ...type.body, color: palette.textMuted }}>Para corregir tu teléfono, contacta a soporte.</Text>
          </View>}
        </FormSection>

        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: Gap.sm, paddingHorizontal: Pad.micro }}>
          <MaterialIcons name="info-outline" size={18} color={palette.textMuted} accessible={false} />
          <Text style={{ ...type.body, color: palette.textMuted, flex: 1 }}>La identidad se revisa presencialmente antes de jugar. Si cambias tu nombre o foto, el rival debe revisarlos de nuevo.</Text>
        </View>
        {error ? <View accessibilityRole="alert" style={{ flexDirection: "row", gap: Gap.sm, padding: Pad.base, backgroundColor: palette.danger10, borderRadius: Radius.lg }}>
          <MaterialIcons name="error-outline" size={20} color={palette.danger} accessible={false} />
          <Text selectable accessibilityLiveRegion="polite" style={{ ...type.body, flex: 1, color: palette.danger }}>{error}</Text>
        </View> : null}
      </View>
    </KeyboardAwareScrollView>
    <FormSaveBar label={jugador ? "Guardar cambios" : equipoId ? "Registrar jugador" : "Crear perfil"} saving={saving} disabled={pickingPhoto} onSave={save} onHeightChange={setSaveBarHeight} />
    <ConfirmationModal visible={discard} title="Descartar cambios" message="Los cambios sin guardar se perderán." confirmLabel="Salir" onClose={() => setDiscard(false)} onConfirm={() => { allowLeave.current = true; setTelefono(""); setDiscard(false); if (pendingAction.current) navigation.dispatch(pendingAction.current); else router.back() }} />
  </>
}
