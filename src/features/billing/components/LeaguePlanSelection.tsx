import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Pressable, Text, View } from "react-native"
import { Fonts, Gap, Pad, Radius, usePalette } from "@/constants/theme"
import { adFreeApi, adFreeKey, type LeagueManagementPlan } from "../ad-free"
import { useToast } from "@/shared/components/Toast"

export default function LeaguePlanSelection({ userId, plan }: { userId: string; plan: LeagueManagementPlan }) {
  const Palette = usePalette()
  const toast = useToast()
  const client = useQueryClient()
  const [leagueId, setLeagueId] = useState(plan.selectedLeagueId)
  const [ids, setIds] = useState(plan.freeDivisionIds)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(plan.selectionRequired || !plan.selectedLeagueId)
  const [showBackup, setShowBackup] = useState(plan.selectionRequired)
  const league = plan.leagues.find((item) => item.id === leagueId)
  const savedLeague = plan.leagues.find((item) => item.id === plan.selectedLeagueId)
  const dirty = leagueId !== plan.selectedLeagueId || ids.length !== plan.freeDivisionIds.length || ids.some((id) => !plan.freeDivisionIds.includes(id))
  const canSave = !!league && (!league.divisiones.length || !!ids.length) && (dirty || plan.selectionRequired)
  const save = async () => {
    if (!leagueId || saving || !canSave) return
    setSaving(true)
    try {
      await adFreeApi.select({ leagueId, freeDivisionIds: ids, expectedVersion: plan.selectionVersion })
      await Promise.all([
        client.invalidateQueries({ queryKey: adFreeKey(userId) }),
        client.invalidateQueries({ queryKey: ["account-quota"] }),
        client.invalidateQueries({ queryKey: ["leagues"] }),
        client.invalidateQueries({ queryKey: ["divisions"] }),
        client.invalidateQueries({ queryKey: ["division"] }),
      ])
      toast.success("Selección guardada")
    } catch {
      toast.error("No se pudo guardar. Actualiza y revisa tu selección antes de reintentar.")
      await client.invalidateQueries({ queryKey: adFreeKey(userId) })
    } finally { setSaving(false) }
  }
  const body = { color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 14, lineHeight: 22 }
  const textButton = { minHeight: 48, justifyContent: "center" as const, paddingVertical: Pad.sm }
  return (
    <View style={{ gap: Gap.md, padding: Pad.lg, backgroundColor: Palette.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: plan.selectionRequired ? Palette.warning : Palette.border }}>
      <Text style={{ color: Palette.text, fontFamily: Fonts.display, fontSize: 20 }}>Liga incluida</Text>
      {!plan.leagues.length ? <Text style={body}>Todavía no tienes ligas. Crea tu primera liga desde Mis ligas para usar tu plan.</Text> : <>
      {plan.selectionRequired && <Text style={{ ...body, color: Palette.warning, fontFamily: Fonts.semiBold }}>Elige tu liga y guarda la selección para continuar administrando.</Text>}
      {!editing ? <>
        <Text selectable style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 17 }}>{savedLeague?.nombre ?? "Sin liga seleccionada"}</Text>
        <Text style={body}>{plan.code === "PLAN_1" ? "Todas las divisiones de esta liga están incluidas." : `${plan.freeDivisionIds.length} de 3 divisiones gratuitas seleccionadas.`}</Text>
        {plan.code === "FREE" && savedLeague?.divisiones.filter((division) => plan.freeDivisionIds.includes(division.id)).map((division) => (
          <Text key={division.id} selectable style={body}>✓ {division.nombre}</Text>
        ))}
        <Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={textButton}>
          <Text style={{ color: Palette.cyan, fontFamily: Fonts.semiBold }}>Cambiar selección</Text>
        </Pressable>
      </> : <>
      <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold }}>1. Elige una liga</Text>
      <Text style={body}>Tu plan incluye una liga. Las ligas fuera de tu selección conservan sus datos y su visibilidad pública en modo lectura.</Text>
      {plan.leagues.map((item) => (
        <Pressable key={item.id} disabled={saving} onPress={() => {
          if (item.id === leagueId) return
          setLeagueId(item.id)
          setIds(item.id === plan.selectedLeagueId ? plan.freeDivisionIds : [])
        }}
          accessibilityRole="radio" accessibilityState={{ selected: item.id === leagueId, disabled: saving }}
          style={{ minHeight: 48, padding: Pad.base, gap: Gap.micro, borderRadius: Radius.lg, borderWidth: 1, backgroundColor: item.id === leagueId ? Palette.cyan10 : Palette.surfaceLight, borderColor: item.id === leagueId ? Palette.cyan : Palette.border }}>
          <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold }}>{item.id === leagueId ? "● " : "○ "}{item.nombre}</Text>
          <Text style={body}>{item.divisiones.length} {item.divisiones.length === 1 ? "división" : "divisiones"}</Text>
        </Pressable>
      ))}
      {!!league && <>
        {plan.code === "PLAN_1" && <>
          <Text style={body}>Plan 1 incluye todas las divisiones. Puedes elegir hasta 3 como respaldo para cuando vuelvas al plan gratuito.</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showBackup }} disabled={saving} onPress={() => setShowBackup(!showBackup)} style={textButton}>
            <Text style={{ color: Palette.cyan, fontFamily: Fonts.semiBold }}>{showBackup ? "Ocultar" : "Elegir"} divisiones de respaldo ({ids.length}/3)</Text>
          </Pressable>
        </>}
        {(plan.code === "FREE" || showBackup) && <>
        <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold }}>
          {plan.code === "FREE" ? "2. Elige hasta 3 divisiones" : "Divisiones de respaldo"} · {ids.length}/3
        </Text>
        <Text style={body}>{!league.divisiones.length ? "Esta liga aún no tiene divisiones. Puedes guardar la liga y crearlas después." : ids.length >= 3 ? "Ya elegiste 3. Desmarca una para seleccionar otra." : "Selecciona al menos una. Puedes cambiar tu selección después."}</Text>
        {league.divisiones.map((division) => {
          const selected = ids.includes(division.id)
          const disabled = saving || (!selected && ids.length >= 3)
          return <Pressable key={division.id} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked: selected, disabled }}
            onPress={() => setIds((current) => selected ? current.filter((id) => id !== division.id) : [...current, division.id])}
            style={{ minHeight: 48, padding: Pad.base, borderWidth: 1, borderColor: selected ? Palette.cyan : Palette.border, backgroundColor: selected ? Palette.cyan10 : Palette.surfaceLight, borderRadius: Radius.lg, opacity: disabled && !saving ? 0.5 : 1 }}>
            <Text style={{ color: Palette.text, fontFamily: Fonts.medium }}>{selected ? "☑ " : "☐ "}{division.nombre}</Text>
          </Pressable>
        })}
        </>}
        {plan.code === "PLAN_1" && !!league.divisiones.length && !ids.length && !showBackup && <Text style={body}>Elige al menos una división de respaldo para guardar la selección.</Text>}
        {dirty && <Text accessibilityLiveRegion="polite" style={{ ...body, color: Palette.warning }}>Tienes cambios sin guardar.</Text>}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: saving || !canSave, busy: saving }} disabled={saving || !canSave} onPress={() => { void save() }}
          style={{ minHeight: 48, padding: Pad.md, justifyContent: "center", backgroundColor: Palette.cyan, borderRadius: Radius.lg, opacity: saving || !canSave ? 0.5 : 1 }}>
          <Text style={{ color: Palette.onAccent, textAlign: "center", fontFamily: Fonts.semiBold }}>{saving ? "Guardando…" : "Guardar cambios"}</Text>
        </Pressable>
      </>}
      {!plan.selectionRequired && !!plan.selectedLeagueId && <Pressable accessibilityRole="button" disabled={saving} onPress={() => {
        setLeagueId(plan.selectedLeagueId)
        setIds(plan.freeDivisionIds)
        setEditing(false)
      }} style={textButton}>
        <Text style={{ color: Palette.textSecondary, textAlign: "center", fontFamily: Fonts.medium }}>Cancelar</Text>
      </Pressable>}
      </>}
      </>}
    </View>
  )
}
