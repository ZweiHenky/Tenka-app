import { useState, useCallback, useMemo, useRef, useEffect } from "react"
import { View, Text, TextInput, TouchableOpacity, BackHandler, Switch, Keyboard } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { KeyboardAwareScrollView } from "react-native-keyboard-controller"
import { useIsFocused, useLocalSearchParams, router, useNavigation } from "expo-router"
import type { NavigationAction } from "expo-router/build/react-navigation"
import { Radius, Pad, Gap, usePalette, Fonts } from "@/constants/theme"
import { useToast } from "@/shared/components/Toast"
import { useLeague } from "@/features/league/hooks/useLeagues"
import { useLookups, type Lookups } from "@/features/league/hooks/useLookups"
import { useDivision, useCreateDivision, useUpdateDivision } from "@/features/division/hooks/useDivisions"
import type { Division, LigaCanchaRef } from "@/domain/interfaces/league"
import { SelectField } from "@/shared/components/SelectField"
import { TimeRangePicker } from "@/shared/components/TimeRangePicker"
import DivisionDaysPicker from "@/features/division/components/DivisionDaysPicker"
import CustomHeader from "@/shared/components/CustomHeader"
import LoadingScreen from "@/shared/components/LoadingScreen"
import ErrorState from "@/shared/components/ErrorState"
import { AuthGate } from "@/shared/components/AuthGate"
import ConfirmationModal from "@/shared/components/ConfirmationModal"
import AdvancedFormOptions from "@/shared/components/AdvancedFormOptions"
import FormSection from "@/shared/components/FormSection"
import FormFieldError from "@/shared/components/FormFieldError"
import FormSaveBar from "@/shared/components/FormSaveBar"
import { useFormErrorNavigation } from "@/shared/hooks/useFormErrorNavigation"
import { firstFormError } from "@/shared/utils/first-form-error"
import { competitionFormatDescription, capabilitiesForDivision } from "@/features/division/utils/competition-format"
import { copyCourtSchedule, formScheduleCapacity } from "@/features/division/utils/form-schedule-summary"
import DivisionCourtScheduleEditor from "@/features/division/components/DivisionCourtScheduleEditor"
import {
  buildDivisionPayload,
  EMPTY_COURT_ENTRY,
  hydrateDivisionForm,
  divisionFormErrors,
  prizeFieldErrors,
  type CourtFormEntry,
  type DivisionFormState,
} from "@/features/division/utils/division-form"
import { useAccountQuota } from "@/features/users/hooks/useAccountQuota"
import { quotaExhaustedMessage, quotaIsExhausted } from "@/features/users/quota"
import ManagementAccessGate from "@/features/billing/components/ManagementAccessGate"
import DivisionPrizesEditor from "@/features/division/components/DivisionPrizesEditor"
import MatchRegistrationEditor from '@/features/division/components/MatchRegistrationEditor'
import { registrationPreferences } from '@/features/division/utils/match-registration'
import { useAds } from "@/features/ads/context"

interface FormContentProps {
  id: string
  divisionIdParam: string | null
  isEdit: boolean
  division: Division | null
  lookups: Lookups
  canchas: LigaCanchaRef[]
}

function DivisionFormContent({ id, divisionIdParam, isEdit, division, lookups, canchas }: FormContentProps) {
  const { opportunity } = useAds()
  const Palette = usePalette()
  const toast = useToast()
  const createDivision = useCreateDivision(id)
  const updateDivision = useUpdateDivision(id)

  const [initialForm] = useState<DivisionFormState>(() => hydrateDivisionForm(isEdit ? division : null, canchas))

  const [form, setForm] = useState<DivisionFormState>(initialForm)

  const setCourt = useCallback((canchaId: string, patch: Partial<CourtFormEntry>) => {
    setForm((prev) => ({
      ...prev,
      porCancha: {
        ...prev.porCancha,
        [canchaId]: { ...(prev.porCancha[canchaId] ?? EMPTY_COURT_ENTRY), ...patch },
      },
    }))
  }, [])
  const [saving, setSaving] = useState(false)
  const [showDiscard, setShowDiscard] = useState(false)
  const [advancedExpanded, setAdvancedExpanded] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [footerHeight, setFooterHeight] = useState(90)
  const { attachScroll, attachContent, field: bindField, bindInput, goToError } = useFormErrorNavigation()
  const [expandedCourts, setExpandedCourts] = useState<Record<string, boolean>>({})
  const errors = submitted ? divisionFormErrors(form, canchas) : {}
  const scheduleErrors = divisionFormErrors(form, canchas)
  const { faseLiga } = capabilitiesForDivision(lookups.tiposCompetencia, form.tipoCompetenciaId)
  const capacity = formScheduleCapacity(form, canchas, faseLiga)
  const selectedFormat = lookups.tiposCompetencia.find((option) => option.id === form.tipoCompetenciaId)
  const formatOptions = lookups.tiposCompetencia.map((option) => ({ ...option, description: competitionFormatDescription(option.codigo) }))
  const advancedSummary = [
    form.arbitraje.trim() && Number(form.arbitraje) > 0 ? "Arbitraje configurado" : "",
    form.premios.length ? `${form.premios.length} ${form.premios.length === 1 ? "premio configurado" : "premios configurados"}` : "",
  ].filter(Boolean).join(" · ")
  const navigation = useNavigation()
  const pendingActionRef = useRef<NavigationAction | null>(null)
  const allowLeaveRef = useRef(false)
  const savingRef = useRef(false)

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initialForm), [form, initialForm])

  const handleSave = async () => {
    if (savingRef.current || (isEdit && !dirty)) return
    setSubmitted(true)
    const validation = divisionFormErrors(form, canchas)
    const field = firstFormError(validation, ["nombre", "maxEquipos", "categoriaId", "tipoId", "tipoCompetenciaId", "duracionPartido", "descanso", "diasPartido", "horarioPartido", "porCancha", ...canchas.map((court) => `cancha:${court.id}`), "premios"])
    if (field) {
      if (validation.premios) setAdvancedExpanded(true)
      if (field.startsWith("cancha:")) setExpandedCourts((prev) => ({ ...prev, [field.slice(7)]: true }))
      let target = field
      if (field === "premios") {
        const prize = form.premios.find((item) => Object.keys(prizeFieldErrors(item)).length)
        if (prize) target = `premio:${prize.tipo}:${prize.posicion}:${Object.keys(prizeFieldErrors(prize))[0]}`
      }
      goToError(target)
      toast.error(validation[field as keyof typeof validation]!)
      return
    }

    savingRef.current = true
    setSaving(true)
    try {
      if (isEdit) {
        // El payload de edición no lleva `tipoCompetenciaId`: el formato se fija al crear.
        await updateDivision.mutateAsync({
          id: divisionIdParam!,
          data: buildDivisionPayload(form, { ligaId: id, isEdit: true }),
        })
        toast.success("Cambios guardados")
      } else {
        await createDivision.mutateAsync(buildDivisionPayload(form, { ligaId: id, isEdit: false }))
        toast.success("División creada")
      }
      allowLeaveRef.current = true
      setSaving(false)
      Keyboard.dismiss()
      await opportunity("management-success")
      router.back()
    } catch (e: any) {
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
      <CustomHeader title={isEdit ? "Editar división" : "Nueva división"} onBack={handleBack} />
      <KeyboardAwareScrollView
        ref={attachScroll}
        keyboardShouldPersistTaps="handled"
        bottomOffset={footerHeight + Pad.md}
        contentContainerStyle={{ padding: Pad.base, paddingBottom: footerHeight + Pad.xl }}
      >
        <View ref={attachContent} collapsable={false} style={{ gap: Gap.xl }}>
        <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>* Campos obligatorios</Text>
        <FormSection title="Datos de la división">
            <View {...bindField("nombre")}>
              <Text style={{ fontSize: 13, fontFamily: Fonts.medium, color: Palette.textSecondary, marginBottom: 4 }}>Nombre *</Text>
              <TextInput
                ref={bindInput("nombre")}
                accessibilityLabel="Nombre de la división"
                style={{ backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, borderWidth: 1, borderColor: errors.nombre ? Palette.danger : Palette.border, paddingHorizontal: Pad.base, paddingVertical: Pad.md, fontSize: 15, color: Palette.text }}
                placeholder="Ej: Primera Fuerza"
                placeholderTextColor={Palette.textMuted}
                value={form.nombre}
                onChangeText={(v) => setForm((p) => ({ ...p, nombre: v }))}
                maxLength={30}
              />
              <FormFieldError message={errors.nombre} />
            </View>

            <View {...bindField("maxEquipos")}>
              <Text style={{ fontSize: 13, fontFamily: Fonts.medium, color: Palette.textSecondary, marginBottom: 4 }}>Cupo máximo de equipos *</Text>
              <TextInput
                ref={bindInput("maxEquipos")}
                accessibilityLabel="Cupo máximo de equipos"
                style={{ backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, borderWidth: 1, borderColor: errors.maxEquipos ? Palette.danger : Palette.border, paddingHorizontal: Pad.base, paddingVertical: Pad.md, fontSize: 15, color: Palette.text }}
                placeholder="Ej: 16"
                placeholderTextColor={Palette.textMuted}
                keyboardType="number-pad"
                value={form.maxEquipos}
                onChangeText={(v) => setForm((p) => ({ ...p, maxEquipos: v }))}
                maxLength={3}
              />
              <FormFieldError message={errors.maxEquipos} />
              <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 12, marginTop: Pad.micro }}>Límite de equipos que pueden inscribirse en esta división.</Text>
            </View>

            <View {...bindField("categoriaId")}>
              <SelectField label="Categoría *" error={errors.categoriaId} current={form.categoriaId} options={lookups.categorias} onSelect={(v) => setForm((p) => ({ ...p, categoriaId: v }))} />
            </View>
            <View {...bindField("tipoId")}>
              <SelectField label="Modalidad de fútbol *" error={errors.tipoId} current={form.tipoId} options={lookups.tipos} onSelect={(v) => setForm((p) => ({ ...p, tipoId: v }))} />
            </View>
            <View {...bindField("tipoCompetenciaId")}>
            {isEdit ? (
              <View style={{ gap: Gap.sm }}>
                <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 13 }}>Formato de competencia</Text>
                <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 15 }}>{selectedFormat?.nombre ?? "Formato definido al crear"}</Text>
                {competitionFormatDescription(selectedFormat?.codigo) ? <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13 }}>{competitionFormatDescription(selectedFormat?.codigo)}</Text> : null}
                <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 12 }}>Se define al crear la división y no se puede cambiar.</Text>
                <FormFieldError message={errors.tipoCompetenciaId} />
              </View>
            ) : <SelectField
              label="Formato de competencia *"
              error={errors.tipoCompetenciaId}
              current={form.tipoCompetenciaId}
              options={formatOptions}
              onSelect={(v) => setForm((p) => ({ ...p, tipoCompetenciaId: v }))}
              hint={competitionFormatDescription(selectedFormat?.codigo) ?? "Elige cómo se juega. El formato no se puede cambiar después de crear la división."}
            />}
            </View>
        </FormSection>
        <FormSection title="Reglas del partido">
            <View {...bindField("duracionPartido")}>
              <Text style={{ fontSize: 13, fontFamily: Fonts.medium, color: Palette.textSecondary, marginBottom: 4 }}>Duración del partido (min) *</Text>
              <TextInput
                ref={bindInput("duracionPartido")}
                accessibilityLabel="Duración del partido en minutos"
                style={{ backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, borderWidth: 1, borderColor: errors.duracionPartido ? Palette.danger : Palette.border, paddingHorizontal: Pad.base, paddingVertical: Pad.md, fontSize: 15, color: Palette.text }}
                placeholder="Ej: 50"
                placeholderTextColor={Palette.textMuted}
                keyboardType="number-pad"
                value={form.duracionPartido}
                onChangeText={(v) => setForm((p) => ({ ...p, duracionPartido: v }))}
              />
              <FormFieldError message={errors.duracionPartido} />
            </View>

            <View {...bindField("descanso")}>
              <Text style={{ fontSize: 13, fontFamily: Fonts.medium, color: Palette.textSecondary, marginBottom: 4 }}>Tiempo libre entre partidos (min) *</Text>
              <TextInput
                ref={bindInput("descanso")}
                accessibilityLabel="Tiempo libre entre partidos en minutos"
                style={{ backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, borderWidth: 1, borderColor: errors.descanso ? Palette.danger : Palette.border, paddingHorizontal: Pad.base, paddingVertical: Pad.md, fontSize: 15, color: Palette.text }}
                placeholder="Ej: 10"
                placeholderTextColor={Palette.textMuted}
                keyboardType="number-pad"
                value={form.descanso}
                onChangeText={(v) => setForm((p) => ({ ...p, descanso: v }))}
              />
              <FormFieldError message={errors.descanso} />
              <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12, marginTop: 4 }}>
                0 = sin pausa.
              </Text>
            </View>
            <View accessibilityRole="radiogroup" style={{ gap: Gap.sm }}>
              <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 13 }}>¿Cómo se resuelven los empates? *</Text>
              {[
                { value: false, title: "Empate", description: "1 punto para cada equipo." },
                { value: true, title: "Penales", description: "2 puntos para el ganador y 1 para el perdedor." },
              ].map((option) => {
                const selected = form.usarPenalesEnEmpates === option.value
                return (
                  <TouchableOpacity
                    key={option.title}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => setForm((prev) => ({ ...prev, usarPenalesEnEmpates: option.value }))}
                    style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, padding: Pad.base, minHeight: 48, borderRadius: Radius.lg, borderWidth: 1, borderColor: selected ? Palette.cyan : Palette.border, backgroundColor: selected ? Palette.cyan10 : Palette.surface }}
                  >
                    <MaterialIcons name={selected ? "radio-button-checked" : "radio-button-unchecked"} size={22} color={selected ? Palette.cyan : Palette.textMuted} />
                    <View style={{ flex: 1, gap: Gap.micro }}>
                      <Text style={{ fontFamily: Fonts.semiBold, color: Palette.text, fontSize: 14 }}>{option.title}</Text>
                      <Text style={{ fontFamily: Fonts.sans, color: Palette.textSecondary, fontSize: 12 }}>{option.description}</Text>
                    </View>
                  </TouchableOpacity>
                )
              })}
            </View>
        </FormSection>

        <FormSection title="Registro de partidos">
          <MatchRegistrationEditor value={registrationPreferences(form)} onChange={(settings) => setForm((previous) => ({ ...previous, ...settings }))} faseLiga={faseLiga} disabled={saving} />
        </FormSection>
        <View {...bindField("porCancha")}>
        <FormSection title="Días y horarios" hint="Define cuándo se pueden programar los partidos.">
            {canchas.length > 1 ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.md }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontFamily: Fonts.medium, color: Palette.text }}>Mismo horario en todas las canchas</Text>
                  <Text style={{ fontSize: 12, fontFamily: Fonts.sans, color: Palette.textMuted, marginTop: 2 }}>
                    Apágalo para definir días y horario por cancha, y elegir en cuáles juega esta división
                  </Text>
                </View>
                <Switch
                  accessibilityLabel="Mismo horario en todas las canchas"
                  value={form.mismoHorarioTodasLasCanchas}
                  onValueChange={(value) => setForm((p) => ({ ...p, mismoHorarioTodasLasCanchas: value }))}
                  trackColor={{ false: Palette.dark60, true: Palette.cyan }}
                  thumbColor={Palette.white}
                />
              </View>
            ) : null}

            {form.mismoHorarioTodasLasCanchas || canchas.length <= 1 ? (
              <>
                 <View {...bindField("diasPartido")}>
                <DivisionDaysPicker value={form.diasPartido} onChange={(v) => setForm((p) => ({ ...p, diasPartido: v }))} />
                <FormFieldError message={errors.diasPartido} />
                </View>
                 <View {...bindField("horarioPartido")}>
                <TimeRangePicker
                  value={form.horarioPartido}
                  onChange={(v) => setForm((p) => ({ ...p, horarioPartido: v }))}
                  matchDuration={Number(form.duracionPartido) || undefined}
                  breakDuration={Number(form.descanso) || 0}
                />
                <FormFieldError message={errors.horarioPartido} />
                </View>
              </>
            ) : (
              canchas.map((court) => {
                const entry = form.porCancha[court.id] ?? EMPTY_COURT_ENTRY
                return (
                  <View key={court.id} {...bindField(`cancha:${court.id}`)}>
                    <DivisionCourtScheduleEditor
                      court={court}
                      entry={entry}
                      expanded={expandedCourts[court.id] ?? true}
                      onExpandedChange={(expanded) => setExpandedCourts((prev) => ({ ...prev, [court.id]: expanded }))}
                      onChange={(patch) => setCourt(court.id, patch)}
                      copyOptions={canchas.filter((other) => other.id !== court.id && form.porCancha[other.id]?.juega && !scheduleErrors[`cancha:${other.id}`]).map((other) => ({ id: other.id, nombre: other.nombre }))}
                      onCopy={(sourceId) => {
                        setForm((prev) => copyCourtSchedule(prev, sourceId, court.id))
                        toast.success("Horario copiado. Puedes ajustarlo para esta cancha.")
                      }}
                      duration={Number(form.duracionPartido)}
                      pause={Number(form.descanso)}
                      error={errors[`cancha:${court.id}`]}
                    />
                  </View>
                )
              })
            )}
          <FormFieldError message={errors.porCancha} />
          <View style={{ padding: Pad.base, borderRadius: Radius.lg, gap: Gap.sm, backgroundColor: capacity?.insufficient ? Palette.warning10 : Palette.surface }}>
            <Text style={{ fontFamily: Fonts.semiBold, color: Palette.text, fontSize: 14 }}>Capacidad del horario</Text>
            {capacity ? (
              <>
                <Text style={{ fontFamily: Fonts.medium, color: Palette.text, fontSize: 14 }}>Con este horario {capacity.weeklyMatches === 1 ? "cabe 1 partido" : `caben ${capacity.weeklyMatches} partidos`} por semana.</Text>
                {capacity.matchesPerRound !== null ? <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13 }}>Con el cupo de {form.maxEquipos} equipos, una jornada completa requiere {capacity.matchesPerRound} {capacity.matchesPerRound === 1 ? "partido" : "partidos"}.{Number(form.maxEquipos) % 2 ? " Un equipo descansa por jornada." : ""}</Text> : null}
                {capacity.insufficient ? <Text style={{ fontFamily: Fonts.medium, color: Palette.warning, fontSize: 13 }}>El horario no alcanza para una jornada completa en una semana. Amplía los rangos, agrega días o configura otra cancha.</Text> : null}
                <Text style={{ fontFamily: Fonts.sans, color: Palette.textSecondary, fontSize: 12 }}>Estimación con duración y pausas. Las reservas de otras divisiones se comprueban al programar.{!faseLiga ? " En eliminatoria, los partidos dependen de cada ronda del cuadro." : ""}</Text>
              </>
            ) : <Text style={{ fontFamily: Fonts.sans, color: Palette.textSecondary, fontSize: 13 }}>Completa duración, pausa, días y rangos válidos para calcular cuántos partidos caben.</Text>}
          </View>
        </FormSection>
        </View>


        <AdvancedFormOptions expanded={advancedExpanded} onExpandedChange={setAdvancedExpanded} description="Costo de arbitraje y premios" summary={advancedSummary}>
          <View style={{ gap: Gap.sm }}>
            <Text style={{ fontSize: 13, fontFamily: Fonts.medium, color: Palette.textSecondary }}>Costo de arbitraje por partido ($) · Opcional</Text>
            <TextInput
              style={{ backgroundColor: Palette.surfaceLight, borderRadius: Radius.md, borderWidth: 1, borderColor: Palette.border, paddingHorizontal: Pad.base, paddingVertical: Pad.md, fontSize: 15, color: Palette.text }}
              placeholder="Ej: 1200"
              placeholderTextColor={Palette.textMuted}
              keyboardType="number-pad"
              value={form.arbitraje}
              accessibilityLabel="Costo de arbitraje por partido"
              onChangeText={(v) => setForm((p) => ({ ...p, arbitraje: v }))}
            />
          </View>
          <View {...bindField("premios")}>
          <DivisionPrizesEditor value={form.premios} onChange={(premios) => setForm((prev) => ({ ...prev, premios }))} disabled={saving} showErrors={submitted} errorNavigation={{ field: bindField, bindInput }} />
          <FormFieldError message={errors.premios} />
          </View>
        </AdvancedFormOptions>
        </View>
      </KeyboardAwareScrollView>
      <FormSaveBar label={isEdit ? dirty ? "Guardar cambios" : "Sin cambios" : "Crear división"} disabled={isEdit && !dirty} saving={saving} busyLabel="Guardando división…" onSave={handleSave} onHeightChange={setFooterHeight} />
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

export default function DivisionFormScreen() {
  const Palette = usePalette()
  const raw = useLocalSearchParams<{ id: string; divisionId?: string }>()
  const id = Array.isArray(raw.id) ? raw.id[0] : raw.id
  const divisionIdParam = Array.isArray(raw.divisionId) ? raw.divisionId[0] : raw.divisionId
  const isEdit = Boolean(divisionIdParam)
  const isFocused = useIsFocused()

  const { data: league, isLoading: leagueLoading, error: leagueError } = useLeague(id!, isFocused)
  const lookups = useLookups({ categorias: isFocused, tipos: isFocused, tiposCompetencia: isFocused })
  const { data: division, isLoading: divisionLoading, error: divisionError } = useDivision(divisionIdParam ?? "", isFocused)
  const { data: quota, isLoading: quotaLoading } = useAccountQuota(league?.userId, isFocused && !isEdit)

  if (leagueLoading || (isEdit && divisionLoading) || lookups.isLoading || (!isEdit && quotaLoading)) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title={isEdit ? "Editar división" : "Nueva división"} />
        <LoadingScreen />
      </View>
    )
  }

  if (leagueError || divisionError) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title="Error" onBack={() => router.back()} />
        <ErrorState message={((leagueError || divisionError) as Error).message} onRetry={() => {}} fullScreen />
      </View>
    )
  }

  if (!isEdit && quotaIsExhausted(quota, "divisions")) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title="Nueva división" onBack={() => router.back()} />
        <ErrorState message={quotaExhaustedMessage("divisions")} fullScreen />
      </View>
    )
  }

  return (
    <AuthGate>
      <ManagementAccessGate access={isEdit ? division?.managementAccess : league?.managementAccess} reason={isEdit ? division?.managementReason : league?.managementReason} resourceName="División">
      <DivisionFormContent
        key={isEdit ? divisionIdParam : "create"}
        id={id!}
        divisionIdParam={divisionIdParam ?? null}
        isEdit={isEdit}
        division={division ?? null}
        lookups={lookups}
        canchas={(league?.canchas ?? []).filter((court) => court.activa)}
      />
      </ManagementAccessGate>
    </AuthGate>
  )
}
