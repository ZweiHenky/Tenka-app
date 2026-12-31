import { useEffect, useRef, useState } from "react"
import { Keyboard, Text, TouchableOpacity, View } from "react-native"
import { useNavigation } from "expo-router"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"
import type { Jugador } from "@/domain/interfaces/player"
import FormTextField from "@/shared/components/FormTextField"
import ConfirmationModal from "@/shared/components/ConfirmationModal"
import { useToast } from "@/shared/components/Toast"
import { useUpdateJugador, useUpdateMyProfile } from "../hooks/useJugadores"
import { needsPhone, normalizedPhone } from "../utils/player-phone"

type Props = {
  players: Jugador[]
  teamId?: string
  onEdit: (player: Jugador) => void
  refresh: () => Promise<unknown>
}

export default function PendingPhones({ players, teamId, onEdit, refresh }: Props) {
  const palette = usePalette()
  const toast = useToast()
  const navigation = useNavigation()
  const mine = useUpdateMyProfile()
  const team = useUpdateJugador()
  const [expanded, setExpanded] = useState(!teamId)
  const [values, setValues] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const [leave, setLeave] = useState<Parameters<typeof navigation.dispatch>[0] | null>(null)
  const allowed = useRef(false)
  const dirty = players.some(({ id }) => !!values[id])

  useEffect(() => navigation.addListener("beforeRemove", (event) => {
    if (allowed.current || (!dirty && !busy.current)) return
    event.preventDefault()
    if (!busy.current) setLeave(event.data.action)
  }), [dirty, navigation])

  const save = async () => {
    if (busy.current) return
    Keyboard.dismiss()
    const entries = players.filter((p) => p.foto && (!teamId || values[p.id]?.trim()))
    const issues: Record<string, string> = {}
    const seen = new Map<string, string>()
    for (const { id } of entries) {
      const phone = normalizedPhone(values[id] ?? "")
      if (!phone) issues[id] = "Escribe 10 dígitos para México o incluye el prefijo internacional con +."
      else {
        const previous = seen.get(phone)
        if (previous) issues[previous] = issues[id] = "Cada jugador necesita un teléfono distinto."
        seen.set(phone, id)
      }
    }
    setErrors(issues)
    if (!entries.length || Object.keys(issues).length) return
    busy.current = true
    setSaving(true)
    let saved = 0
    try {
      for (const { id } of entries) {
        try {
          const telefono = values[id].trim()
          const updated = teamId
            ? await team.mutateAsync({ id, data: { equipoId: teamId, telefono } })
            : await mine.mutateAsync({ telefono })
          if (needsPhone(updated)) {
            issues[id] = "El servidor no confirmó el registro. Actualiza el perfil antes de continuar."
            continue
          }
          saved++
          setValues((current) => ({ ...current, [id]: "" }))
        } catch (error) {
          const status = (error as { response?: { status?: number } }).response?.status
          issues[id] = status === 409 ? "Este teléfono ya está registrado. Si es tuyo, contacta a soporte."
            : status === 422 ? "Revisa los datos del perfil. Si ya registraste un teléfono, contacta a soporte."
              : "No se pudo guardar. Inténtalo de nuevo."
          if (!status || status === 401 || status === 403) break
        }
      }
      setErrors(issues)
      if (saved) toast.success(saved === 1 ? "Teléfono registrado" : `${saved} teléfonos registrados`)
      if (Object.keys(issues).length) await refresh()
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const button = { backgroundColor: palette.cyan, minHeight: 48, borderRadius: Radius.md, justifyContent: "center" as const, alignItems: "center" as const }
  const label = { color: palette.onAccent, fontFamily: Fonts.semiBold }
  return <View style={{ padding: Pad.base, gap: Gap.md, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: Radius.lg }}>
    <Text accessibilityRole="header" style={{ fontFamily: Fonts.displayBold, fontSize: 19, color: palette.text }}>
      {!teamId ? "Actualiza tu perfil" : players.length === 1 ? "1 jugador sin teléfono" : `${players.length} jugadores sin teléfono`}
    </Text>
    <Text style={{ color: palette.textSecondary, lineHeight: 20 }}>
      {teamId ? "Registra los teléfonos de los jugadores sin cuenta para que puedan participar. Puedes hacerlo por partes."
        : "Ahora usamos un teléfono privado en lugar de la CURP. Regístralo para abrir tu perfil. Conservarás tus equipos e historial."}
    </Text>
    {!expanded ? <TouchableOpacity accessibilityRole="button" style={button} onPress={() => setExpanded(true)}>
      <Text style={label}>Completar teléfonos</Text>
    </TouchableOpacity> : <>
      <Text style={{ color: palette.textMuted }}>Usa 10 dígitos en México o el prefijo internacional con +. Cada número es privado y único. Para cambiarlo necesitarás contactar a soporte.</Text>
      {players.map((player) => {
        const { id, nombre } = player
        const dorsal = player.equipos?.find((entry) => entry.equipoId === teamId)?.dorsal
        const name = dorsal == null ? nombre : `#${dorsal} ${nombre}`
        return player.foto ? <FormTextField key={id} label={teamId ? name : "Teléfono *"} icon="phone" keyboardType="phone-pad"
          value={values[id] ?? ""} editable={!saving} maxLength={32} autoComplete="off" autoCorrect={false} placeholder="Teléfono"
          error={errors[id]} onChangeText={(text) => {
            setValues((current) => ({ ...current, [id]: text }))
            setErrors((current) => ({ ...current, [id]: "" }))
          }} /> : <TouchableOpacity key={id} accessibilityRole="button" disabled={saving} onPress={() => onEdit(player)} style={{ minHeight: 48, justifyContent: "center" }}>
          <Text style={{ color: palette.cyan, fontFamily: Fonts.semiBold }}>{teamId ? `${name} · ` : ""}Completar foto y teléfono</Text>
        </TouchableOpacity>
      })}
      {players.some((p) => p.foto) && <TouchableOpacity accessibilityRole="button" disabled={saving || !dirty} onPress={save} style={{ ...button, opacity: saving || !dirty ? 0.6 : 1 }}>
        <Text style={label}>{saving ? "Guardando…" : teamId ? "Guardar teléfonos" : "Guardar y continuar"}</Text>
      </TouchableOpacity>}
    </>}
    <ConfirmationModal visible={!!leave} title="Descartar cambios" message="Se perderán los teléfonos que aún no guardaste." confirmLabel="Salir"
      onClose={() => setLeave(null)} onConfirm={() => { allowed.current = true; setValues({}); if (leave) navigation.dispatch(leave) }} />
  </View>
}
