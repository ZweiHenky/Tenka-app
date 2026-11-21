import { useState } from "react"
import { ActivityIndicator, Linking, Platform, Pressable, Text, View } from "react-native"
import { MaterialIcons } from "@expo/vector-icons"
import { router } from "expo-router"
import { authClient } from "@/infrastructure/auth/client"
import {
  useAbandonBillingCheckout,
  useAbandonBillingChangeOperation,
  useActiveBillingCheckout,
  useBillingCatalog,
  useBillingPurchaseSelection,
  useBillingState,
  usePreviewBillingChange,
  useSyncBillingCheckout,
  useSelectMigrationDivision,
} from "@/features/billing/hooks/useBilling"
import { useBillingOfferings } from "@/features/billing/hooks/useBillingOfferings"
import { useRecoveredBillingSync } from "@/features/billing/hooks/useRecoveredBillingSync"
import { useBillingChangeContinuation } from "@/features/billing/hooks/useBillingChangeContinuation"
import BillingChangeSummary from "@/features/billing/components/BillingChangeSummary"
import BillingPlanCard from "@/features/billing/components/BillingPlanCard"
import BillingCapacitySelector from "@/features/billing/components/BillingCapacitySelector"
import BillingPurchasePlan from "@/features/billing/components/BillingPurchasePlan"
import BillingHelp from "@/features/billing/components/BillingHelp"
import { useBillingDivisions } from "@/features/billing/hooks/useBillingDivisions"
import {
  GooglePlaySandboxPurchaseFlowError,
  useGooglePlaySandboxPurchase,
} from "@/features/billing/hooks/useGooglePlaySandboxPurchase"
import { useGooglePlayProductChange } from "@/features/billing/hooks/useGooglePlayProductChange"
import { COMMERCE_CAPACITIES, isCommerceCapacity } from "@/features/billing/commerce-policy"
import {
  canStartGooglePlaySandboxPurchase,
  canUseGooglePlaySandboxPurchases,
} from "@/features/billing/google-play-sandbox-policy"
import type { BillingChangePreview, BillingInterval, BillingOfferingPeriod } from "@/features/billing/types"
import {
  billingCheckoutTitle,
  billingCheckoutNotice,
  billingChangeAbandonErrorNotice,
  billingChangeIneligibleNotice,
  billingChangeRequestErrorNotice,
  billingIntervalLabel,
  billingPeriodDisplay,
  initialBillingCapacity,
} from "@/features/billing/utils/billing-display"
import { getApiErrorMetadata } from "@/infrastructure/api/errors"
import { Fonts, Gap, MaxContentWidth, Pad, usePalette, Radius } from "@/constants/theme"
import CustomHeader from "@/shared/components/CustomHeader"
import EmptyState from "@/shared/components/EmptyState"
import ErrorState from "@/shared/components/ErrorState"
import LoadingScreen from "@/shared/components/LoadingScreen"
import PullToRefresh from "@/shared/components/PullToRefresh"
import ConfirmationModal from "@/shared/components/ConfirmationModal"
import { useToast } from "@/shared/components/Toast"
import { env } from "@/infrastructure/config/env"

const CAPACITIES = COMMERCE_CAPACITIES
const CHANGE_INTERVALS: BillingInterval[] = ["MONTHLY"]
type AvailableBillingPeriod = Extract<BillingOfferingPeriod, { status: "AVAILABLE" }>

// Historical capacity checkout UI; retained for reference during the ad-free migration.
// This screen is no longer mounted by the application router.
export default function HistoricalCapacityBillingScreen() {
  const Palette = usePalette()
  const toast = useToast()
  const { data: session, isPending: sessionPending } = authClient.useSession()
  const userId = session?.user?.id
  const stateQuery = useBillingState(userId, !sessionPending && !!userId)
  const billingState = stateQuery.data
  const hasActiveSubscription = billingState?.effectiveAccess === "PAID" || billingState?.effectiveAccess === "LOCAL_GRACE"
  const role = billingState?.role
  const catalogQuery = useBillingCatalog(role, stateQuery.isSuccess)
  const catalog = catalogQuery.data
  const activeCheckoutQuery = useActiveBillingCheckout(userId, role, stateQuery.isSuccess)
  const activeCheckout = activeCheckoutQuery.data
  const selectionQuery = useBillingPurchaseSelection(userId, role, stateQuery.isSuccess)
  const divisionsQuery = useBillingDivisions(userId, role === "LIGA")
  const syncCheckout = useSyncBillingCheckout(userId)
  const abandonCheckout = useAbandonBillingCheckout(userId)
  const selectMigrationDivision = useSelectMigrationDivision(userId)
  const nativePlatform = Platform.OS === "ios" || Platform.OS === "android"
  const canLoadOfferings = role === "LIGA"
    && nativePlatform
    && !!billingState?.revenueCatAppUserId
    && catalogQuery.isSuccess
    && !!catalog?.available
    && !!catalog.release
  const offeringsQuery = useBillingOfferings({
    appUserId: billingState?.revenueCatAppUserId,
    catalog,
    role,
    enabled: canLoadOfferings,
  })
  const [selectedCapacity, setSelectedCapacity] = useState<number | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [pendingPurchase, setPendingPurchase] = useState<AvailableBillingPeriod | null>(null)
  const [confirmAbandon, setConfirmAbandon] = useState(false)
  const [confirmAbandonChangeId, setConfirmAbandonChangeId] = useState<string | null>(null)
  const [pendingChangeStep, setPendingChangeStep] = useState<"FIRST" | "FINAL" | null>(null)
  const [selectedDivisionOverride, setSelectedDivisionOverride] = useState<string[] | null>(null)
  const [changeCapacity, setChangeCapacity] = useState<number | null>(null)
  const [changePreview, setChangePreview] = useState<BillingChangePreview | null>(null)
  const [showChangeDetails, setShowChangeDetails] = useState(false)
  const [showPlanChange, setShowPlanChange] = useState(false)
  const [showTestTools, setShowTestTools] = useState(false)
  const [renewalDivisionIds, setRenewalDivisionIds] = useState<string[]>([])
  const previewChange = usePreviewBillingChange(userId)
  const abandonChange = useAbandonBillingChangeOperation(userId)

  const sandboxRuntimeEligible = canUseGooglePlaySandboxPurchases({
    appEnvironment: env.APP_ENV,
    platform: Platform.OS,
    catalogEnvironment: catalog?.environment,
    explicitlyEnabled: env.BILLING_GOOGLE_SANDBOX_PURCHASES,
    role,
    appUserId: billingState?.revenueCatAppUserId,
  })
  const sandboxPurchasesEnabled = canStartGooglePlaySandboxPurchase({
    runtimeEligible: sandboxRuntimeEligible,
    effectiveAccess: billingState?.effectiveAccess,
    billingStatePurchasesEnabled: billingState?.purchasesEnabled === true,
    catalogPurchasesEnabled: catalog?.purchasesEnabled === true,
    activeCheckoutRecovered: activeCheckoutQuery.isSuccess,
    activeCheckoutExists: !!activeCheckout,
    activeChangeExists: !!billingState?.activeChangeOperation,
    prerequisitesReady: selectionQuery.isSuccess && !divisionsQuery.isPending && !divisionsQuery.isError,
  })
  const sandboxPurchase = useGooglePlaySandboxPurchase({
    enabled: sandboxPurchasesEnabled,
    userId,
    appUserId: billingState?.revenueCatAppUserId,
    role,
    catalogEnvironment: catalog?.environment,
    releaseVersion: catalog?.release?.version,
  })
  const productChange = useGooglePlayProductChange({
    enabled: sandboxRuntimeEligible,
    userId,
    appUserId: billingState?.revenueCatAppUserId,
    role,
    catalogEnvironment: catalog?.environment,
    releaseVersion: catalog?.release?.version,
  })

  const activeCapacity = selectedCapacity
    ?? initialBillingCapacity(billingState?.effectiveCapacity ?? 0)
  const selectedOffering = offeringsQuery.data?.capacities
    .find(({ capacity }) => capacity === activeCapacity)
  const selectedDivisionIds = selectedDivisionOverride
    ?? selectionQuery.data?.items.filter((item) => !item.fixedByFreeGrant).map((item) => item.divisionId)
    ?? []
  const fixedDivisionId = billingState?.freeManagementGrant?.divisionId
  const editableCapacity = activeCapacity - (fixedDivisionId ? 1 : 0)
  const selectionFitsCapacity = selectedDivisionIds.length <= editableCapacity
  const activeChangeOperation = billingState?.activeChangeOperation
  const recoveredChangeAttemptId = activeChangeOperation?.activeAttempt?.id ?? null
  const continuation = useBillingChangeContinuation({
    userId, operation: activeChangeOperation, nextAction: billingState?.nextAction,
    enabled: false, // Monthly-only rollout: no new periodicity confirmations.
    busy: productChange.isPending || abandonChange.isPending,
    blocked: pendingChangeStep !== null || pendingPurchase !== null || confirmAbandon || confirmAbandonChangeId !== null,
  })
  const visibleChangeStep = pendingChangeStep ?? (continuation.visible ? "FINAL" : null)
  useRecoveredBillingSync({
    userId, enabled: role === "LIGA" && !productChange.isPending && pendingChangeStep === null,
    attemptId: recoveredChangeAttemptId,
    scheduledOperationId: activeChangeOperation?.status === "SCHEDULED" ? activeChangeOperation.id : null,
    scheduledAt: activeChangeOperation?.scheduledAt,
    sync: syncCheckout.mutateAsync,
  })
  const authoritativeChangeCapacity = activeChangeOperation?.target?.capacity
    ?? activeChangeOperation?.current?.capacity
    ?? null
  const availableChangeCapacities = offeringsQuery.data
    ? offeringsQuery.data.capacities
      .filter(({ capacity, periods }) => isCommerceCapacity(capacity) && periods.some(({ status, billingInterval }) => status === "AVAILABLE" && billingInterval === "MONTHLY"))
      .map(({ capacity }) => capacity)
    : CAPACITIES
  const resolvedChangeCapacity = changeCapacity
    ?? authoritativeChangeCapacity
    ?? (availableChangeCapacities.includes(billingState?.effectiveCapacity ?? 0)
      ? billingState?.effectiveCapacity ?? null
      : null)
  const availableChangeIntervals = offeringsQuery.data && resolvedChangeCapacity
    ? offeringsQuery.data.capacities
      .find(({ capacity }) => capacity === resolvedChangeCapacity)
      ?.periods.filter(({ status, billingInterval }) => status === "AVAILABLE" && billingInterval === "MONTHLY")
      .map(({ billingInterval }) => billingInterval) ?? []
    : CHANGE_INTERVALS
  const resolvedChangeInterval: BillingInterval = "MONTHLY"
  const selectedChangePeriod = offeringsQuery.data?.capacities
    .find(({ capacity }) => capacity === resolvedChangeCapacity)
    ?.periods.find(({ billingInterval }) => billingInterval === "MONTHLY")
  const changeStore = billingState?.subscriptionManagement?.store ?? offeringsQuery.data?.store
  const canPreviewBillingChange = role === "LIGA"
    && billingState?.effectiveAccess === "PAID"
    && billingState.subscriptionManagement?.billingInterval === "MONTHLY"
    && billingState?.purchasesEnabled === true
    && nativePlatform
    && !!offeringsQuery.data
    && offeringsQuery.data.store === changeStore
    && (changeStore === "GOOGLE" || changeStore === "APPLE")
  const hasActiveChangeOperation = !!activeChangeOperation
  const changeSelectorsDisabled = previewChange.isPending || hasActiveChangeOperation
  const canRequestChangePreview = canPreviewBillingChange
    && !changeSelectorsDisabled
    && resolvedChangeCapacity !== null
    && resolvedChangeCapacity !== billingState?.effectiveCapacity
    && isCommerceCapacity(resolvedChangeCapacity)
    && resolvedChangeInterval !== null
    && availableChangeIntervals.includes(resolvedChangeInterval)

  const displayedChange = activeChangeOperation
    ? {
      recovered: true,
      eligible: true,
      reason: null,
      operationId: activeChangeOperation.id ?? null,
      operationStatus: activeChangeOperation.status,
      current: activeChangeOperation.current ?? null,
      target: activeChangeOperation.target ?? null,
      firstStep: activeChangeOperation.firstStep ?? null,
      direction: activeChangeOperation.direction ?? null,
      timing: activeChangeOperation.timing ?? null,
      requiresRenewalSelection: activeChangeOperation.requiresRenewalSelection === true,
      operationVersion: activeChangeOperation.version,
      activeAttempt: activeChangeOperation.activeAttempt,
      lastErrorCode: activeChangeOperation.lastErrorCode,
    }
    : changePreview
      ? { ...changePreview, recovered: false, operationVersion: null, activeAttempt: null, lastErrorCode: null }
      : null
  const displayedTargetPeriod = displayedChange?.target
    ? offeringsQuery.data?.capacities
      .find(({ capacity }) => capacity === displayedChange.target?.capacity)
      ?.periods.find(({ billingInterval }) => billingInterval === displayedChange.target?.billingInterval)
    : null
  const displayedFirstStepPeriod = displayedChange?.firstStep
    ? offeringsQuery.data?.capacities
      .find(({ capacity }) => capacity === displayedChange.firstStep?.capacity)
      ?.periods.find(({ billingInterval }) => billingInterval === displayedChange.firstStep?.billingInterval)
    : null

  const toggleDivision = (divisionId: string) => {
    if (divisionId === fixedDivisionId) return
    if (selectedDivisionIds.includes(divisionId)) {
      setSelectedDivisionOverride(selectedDivisionIds.filter((id) => id !== divisionId))
      return
    }
    if (selectedDivisionIds.length >= editableCapacity) {
      toast.info(`Este plan admite ${activeCapacity} divisiones en total.`)
      return
    }
    setSelectedDivisionOverride([...selectedDivisionIds, divisionId])
  }

  const presentPurchaseOutcome = (outcome: Awaited<ReturnType<typeof sandboxPurchase.mutateAsync>>) => {
    if (outcome.status === "SDK_CONFIRMED") {
      toast.info("Estamos confirmando tu compra. No necesitas repetirla.")
    } else if (outcome.status === "CANCELED") {
      toast.info("Cancelación recibida. Estamos comprobando el resultado.")
    } else if (outcome.status === "PENDING") {
      toast.info("El pago está pendiente. No vuelvas a comprar; se verificará cuando Google Play lo complete.")
    } else if (outcome.status === "ALREADY_PURCHASED") {
      toast.info("Ya tienes esta compra en Google Play. Estamos actualizando tu plan.")
    } else if (outcome.status === "OWNERSHIP_CONFLICT") {
      toast.error("Esta compra está vinculada a otra cuenta. Contacta soporte.")
    } else {
      if (outcome.nativeErrorReason === "UNSUPPORTED_REPLACEMENT_MODE") {
        toast.error("Google Play rechazó el modo de cambio solicitado. No repitas la compra; el servidor verificará el intento.")
      } else if (outcome.nativeErrorReason === "SOURCE_PURCHASE_NOT_FOUND") {
        toast.error("Google Play no encontró la suscripción anterior en este dispositivo. No repitas la compra; el servidor verificará el intento.")
      } else {
        toast.info("No pudimos confirmar el resultado. Estamos comprobándolo con Google Play; no necesitas repetir la compra.")
      }
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      const refreshes: Promise<unknown>[] = [stateQuery.refetch()]
      if (role === "LIGA") refreshes.push(catalogQuery.refetch())
      if (canLoadOfferings) refreshes.push(offeringsQuery.refetch())
      if (role === "LIGA") refreshes.push(activeCheckoutQuery.refetch())
      if (role === "LIGA") refreshes.push(selectionQuery.refetch(), divisionsQuery.refetch())
      await Promise.allSettled(refreshes)
    } finally {
      setRefreshing(false)
    }
  }

  const handleSandboxPurchase = async () => {
    if (!pendingPurchase || !sandboxPurchasesEnabled) {
      setPendingPurchase(null)
      return
    }
    try {
      const outcome = await sandboxPurchase.mutateAsync({
        period: pendingPurchase,
        divisionIds: selectedDivisionIds,
      })
      presentPurchaseOutcome(outcome)
    } catch (error) {
      const code = error instanceof GooglePlaySandboxPurchaseFlowError ? error.code : "FAILED"
      if (code === "RETRYABLE") toast.error("No pudimos conectar con Google Play. Inténtalo nuevamente.")
      else if (code === "IN_PROGRESS") toast.info("Ya hay una compra en curso.")
      else if (code === "DISABLED") toast.error("Las compras no están disponibles en esta versión.")
      else toast.error("No pudimos completar la compra.")
    } finally {
      setPendingPurchase(null)
    }
  }

  const handleSyncCheckout = async () => {
    if (!activeCheckout) return
    try {
      const result = await syncCheckout.mutateAsync(activeCheckout.id)
      if (result.attempt?.status === "VERIFIED") {
        toast.success("Compra verificada. Tu estado de facturación fue actualizado.")
      } else if (result.attempt?.status === "CANCELED") {
        toast.success("Cancelación confirmada. El intento de compra quedó cerrado.")
      } else if (result.status === "PENDING") {
        toast.info(activeCheckout.status === "CANCEL_REPORTED"
          ? billingCheckoutNotice("CANCEL_REPORTED") : "La verificación sigue pendiente. No vuelvas a comprar.")
      } else {
        toast.info("La sincronización terminó y el estado de la compra fue actualizado.")
      }
    } catch {
      toast.error("No pudimos consultar la verificación. Inténtalo nuevamente.")
    }
  }

  const handleAbandonCheckout = async () => {
    if (!activeCheckout || activeCheckout.status !== "VERIFICATION_PENDING") return
    try {
      const result = await abandonCheckout.mutateAsync({
        attemptId: activeCheckout.id,
        expectedVersion: activeCheckout.version,
      })
      if (result.status === "ABANDONED") {
        toast.success("El intento sin compra fue liberado. Ya puedes preparar una prueba nueva.")
      } else if (result.status === "SYNCHRONIZED") {
        toast.info("La reconciliación encontró un estado final. Revisa tu acceso antes de volver a comprar.")
      } else if (result.reason === "settlement_window") {
        toast.info("Aún está dentro de la ventana de seguridad. Vuelve a intentarlo una hora después de iniciar la compra.")
      } else if (result.reason === "commercial_evidence") {
        toast.info("Hay evidencia comercial asociada. El intento no se liberó para evitar una compra duplicada.")
      } else {
        toast.info("RevenueCat todavía no permite confirmar que el intento esté vacío. Inténtalo más tarde.")
      }
    } catch {
      toast.error("No pudimos liberar el intento de forma segura. Actualiza el estado e inténtalo nuevamente.")
    } finally {
      setConfirmAbandon(false)
    }
  }

  const handleChangePreview = async () => {
    if (!canRequestChangePreview || !resolvedChangeCapacity || !resolvedChangeInterval) return
    try {
      const result = await previewChange.mutateAsync({
        logicalProductId: `tenka_capacity_${resolvedChangeCapacity}`,
        billingInterval: resolvedChangeInterval,
      })
      setChangePreview(result)
      setRenewalDivisionIds([])
      if (!result.eligible) toast.info(billingChangeIneligibleNotice(result.reason))
    } catch (error) {
      const { code } = getApiErrorMetadata(error)
      void stateQuery.refetch()
      toast.error(billingChangeRequestErrorNotice(code))
    }
  }

  const handleAbandonChange = async () => {
    if (activeChangeOperation?.status !== "SECOND_STEP_PENDING"
      || !activeChangeOperation.id || activeChangeOperation.activeAttempt) return
    try {
      await abandonChange.mutateAsync(activeChangeOperation.id)
      setChangePreview(null)
      toast.success("Conservas el aumento de divisiones y tu periodicidad actual.")
    } catch (error) {
      toast.error(billingChangeAbandonErrorNotice(getApiErrorMetadata(error).code))
    } finally {
      setConfirmAbandonChangeId(null)
    }
  }

  const handleProductChange = async () => {
    const step = visibleChangeStep
    if (!step) return
    continuation.dismiss()
    setPendingChangeStep(null)
    try {
      const outcome = step === "FIRST"
        ? changePreview?.eligible && changePreview.current
          ? await productChange.mutateAsync({
            step: "FIRST",
            targetVariantId: changePreview.target.variantId,
            expectedSourceVariantId: changePreview.current.variantId,
            previewFingerprint: changePreview.previewFingerprint,
            replacementMode: changePreview.timing === "DEFERRED" ? "DEFERRED" : "CHARGE_PRORATED_PRICE",
            ...(changePreview.requiresRenewalSelection ? { renewalDivisionIds } : {}),
          })
          : null
        : activeChangeOperation?.status === "SECOND_STEP_PENDING"
          ? await productChange.mutateAsync({
            step: "FINAL",
            operationId: activeChangeOperation.id,
            expectedVersion: activeChangeOperation.version,
          })
          : null
      if (!outcome) return
      if (step === "FIRST") {
        setChangePreview(null)
        setShowPlanChange(false)
      }
      presentPurchaseOutcome(outcome)
    } catch (error) {
      if (error instanceof GooglePlaySandboxPurchaseFlowError) {
        if (error.code === "IN_PROGRESS") toast.info("Ya hay un cambio de plan en curso.")
        else if (error.code === "DISABLED") toast.error("Los cambios de plan no están disponibles en esta versión.")
        else toast.error("No pudimos abrir Google Play. El servidor conservará el intento para verificarlo.")
      } else {
        const { code } = getApiErrorMetadata(error)
        if (code === "BILLING_CHANGE_PREVIEW_STALE" || code === "BILLING_CHANGE_CHANGED") {
          setChangePreview(null)
        }
        toast.error(billingChangeRequestErrorNotice(code))
      }
      void stateQuery.refetch()
    } finally {
      setPendingChangeStep(null)
    }
  }

  const handleOpenStoreSubscription = async () => {
    const management = billingState?.subscriptionManagement
    if (!management) return
    try {
      await Linking.openURL(management.url)
    } catch {
      toast.error("No pudimos abrir la gestión de tu suscripción en la tienda.")
    }
  }

  if (sessionPending || stateQuery.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title="Planes y facturación" onBack={() => router.back()} />
        <LoadingScreen />
      </View>
    )
  }

  if (stateQuery.isError || !billingState) {
    return (
      <View style={{ flex: 1, backgroundColor: Palette.black }}>
        <CustomHeader title="Planes y facturación" onBack={() => router.back()} />
        <ErrorState
          fullScreen
          message="No pudimos consultar el estado de tu cuenta."
          onRetry={() => void stateQuery.refetch()}
        />
      </View>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: Palette.black }}>
      <CustomHeader title="Planes y facturación" onBack={() => router.back()} />
      <PullToRefresh refreshing={refreshing} onRefresh={handleRefresh}>
        <View style={{ width: "100%", maxWidth: MaxContentWidth, alignSelf: "center", padding: Pad.base, gap: Gap.base }}>
          <BillingPlanCard state={billingState} testMode={env.APP_ENV !== "production"}
            canChange={canPreviewBillingChange && !hasActiveChangeOperation && !activeCheckout && !productChange.isPending}
            changeOpen={showPlanChange} onChange={() => {
              setShowPlanChange(!showPlanChange)
              setChangePreview(null)
              setChangeCapacity(null)
              setRenewalDivisionIds([])
            }} onManage={() => void handleOpenStoreSubscription()} />

          {role === "LIGA" && ((showPlanChange && canPreviewBillingChange && !activeCheckout) || displayedChange) ? (
            <View style={{ backgroundColor: Palette.surface, borderRadius: Radius.xl, borderWidth: 1, borderColor: Palette.border, padding: Pad.base, gap: Gap.md }}>
              {!activeChangeOperation ? <View style={{ gap: Gap.micro }}>
                <Text accessibilityRole="header" style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 15 }}>
                  Cambiar de plan
                </Text>
                <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19 }}>
                  Elige la capacidad de tu nuevo plan mensual.
                </Text>
              </View> : null}

              {canPreviewBillingChange && !activeChangeOperation ? (
                <>
                  <BillingCapacitySelector capacities={availableChangeCapacities} selected={resolvedChangeCapacity}
                    current={billingState.effectiveCapacity} disabled={changeSelectorsDisabled} onSelect={(capacity) => {
                      setChangeCapacity(capacity)
                      setChangePreview(null)
                      setRenewalDivisionIds([])
                    }} />
                  {!displayedChange && resolvedChangeCapacity !== billingState.effectiveCapacity && selectedChangePeriod?.status === "AVAILABLE" ? (
                    <View accessibilityLiveRegion="polite" style={{ gap: Gap.micro }}>
                      <Text style={{ color: Palette.text, fontFamily: Fonts.semiBold, fontSize: 15 }}>{resolvedChangeCapacity} divisiones · Hasta {resolvedChangeCapacity} ligas</Text>
                      <Text style={{ color: Palette.cyan, fontFamily: Fonts.displayBold, fontSize: 23 }}>{selectedChangePeriod.priceString}<Text style={{ fontFamily: Fonts.sans, fontSize: 13 }}> / mes</Text></Text>
                      <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>{selectedChangePeriod.currencyCode}</Text>
                    </View>
                  ) : null}

                  {!displayedChange?.eligible ? <Pressable
                    accessibilityRole="button"
                    disabled={!canRequestChangePreview}
                    onPress={() => void handleChangePreview()}
                    style={{
                      alignSelf: "flex-start",
                      minHeight: 48,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: Gap.sm,
                      borderRadius: Radius.lg,
                      borderWidth: 1,
                      borderColor: Palette.cyan,
                      backgroundColor: Palette.cyan10,
                      paddingHorizontal: Pad.base,
                      opacity: canRequestChangePreview ? 1 : 0.5,
                    }}
                  >
                    {previewChange.isPending ? (
                      <ActivityIndicator size="small" color={Palette.cyan} />
                    ) : (
                      <MaterialIcons name="difference" size={17} color={Palette.cyan} />
                    )}
                    <Text style={{ color: Palette.cyan, fontFamily: Fonts.semiBold, fontSize: 13 }}>
                      Revisar cambio
                    </Text>
                  </Pressable> : null}
                </>
              ) : null}

              {displayedChange ? (
                <View style={{ gap: Gap.sm, backgroundColor: Palette.surfaceLight, borderRadius: Radius.lg, padding: Pad.md }}>
                  {displayedChange.eligible ? (
                    <>
                      <BillingChangeSummary
                        target={displayedChange.target}
                        status={displayedChange.recovered ? displayedChange.operationStatus : null}
                        timing={displayedChange.timing}
                        price={displayedTargetPeriod?.status === "AVAILABLE" ? displayedTargetPeriod.priceString : undefined}
                        scheduledAt={activeChangeOperation?.scheduledAt}
                        verifying={!!displayedChange.activeAttempt}
                      />
                      {displayedChange.timing === "TWO_STEP" ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: showChangeDetails }} onPress={() => setShowChangeDetails(!showChangeDetails)} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
                        <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.medium, fontSize: 13 }}>{showChangeDetails ? "Ocultar detalles" : "Ver detalles"}</Text>
                      </Pressable> : null}
                      {showChangeDetails && displayedChange.timing === "TWO_STEP" ? (
                        <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19 }}>
                          {displayedChange.firstStep ? `El aumento conserva el pago ${billingIntervalLabel(displayedChange.firstStep.billingInterval).toLowerCase()}. Google Play calcula el ajuste por el tiempo restante. ` : ""}
                          Por ahora no se pueden programar cambios de periodicidad. Puedes mantener el aumento con tu periodicidad actual.
                        </Text>
                      ) : null}
                      {displayedChange.lastErrorCode === "canonical_unsafe_ownership" ? (
                        <Text style={{ color: Palette.danger, fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18 }}>
                          No pudimos comprobar que esta suscripción pertenece a tu cuenta. Contacta soporte antes de continuar.
                        </Text>
                      ) : null}
                      {!displayedChange.recovered && displayedChange.requiresRenewalSelection ? (
                        <View style={{ gap: Gap.sm }}>
                          <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20 }}>Conservarás tu capacidad actual hasta la renovación. Elige las {displayedChange.target?.capacity} divisiones que seguirás administrando después ({renewalDivisionIds.length} seleccionadas).</Text>
                          {(changePreview?.assignedDivisionIds ?? []).map((id) => {
                            const checked = renewalDivisionIds.includes(id)
                            const division = divisionsQuery.data?.find((item) => item.id === id)
                            return <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{ checked }}
                              onPress={() => setRenewalDivisionIds(checked ? renewalDivisionIds.filter((item) => item !== id) : renewalDivisionIds.length < (displayedChange.target?.capacity ?? 0) ? [...renewalDivisionIds, id] : renewalDivisionIds)}
                              style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
                              <MaterialIcons name={checked ? "check-box" : "check-box-outline-blank"} size={24} color={checked ? Palette.cyan : Palette.textMuted} />
                              <Text style={{ flex: 1, color: Palette.text, fontFamily: Fonts.medium }}>{division?.nombre ?? "División asignada"}</Text>
                            </Pressable>
                          })}
                        </View>
                      ) : null}
                      {!displayedChange.recovered && displayedChange.timing !== "TWO_STEP"
                        && displayedChange.current?.billingInterval !== displayedChange.target?.billingInterval ? (
                        <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18 }}>
                          Este cambio todavía no está disponible desde la app.
                        </Text>
                      ) : null}
                      {!displayedChange.recovered
                        && (displayedChange.timing === "TWO_STEP" || displayedChange.current?.billingInterval === displayedChange.target?.billingInterval)
                        && displayedChange.current
                        && displayedChange.target
                        && canPreviewBillingChange
                        && sandboxRuntimeEligible ? (
                        <Pressable
                          accessibilityRole="button"
                          disabled={productChange.isPending || (displayedChange.requiresRenewalSelection && renewalDivisionIds.length !== displayedChange.target.capacity)}
                          onPress={() => setPendingChangeStep("FIRST")}
                          style={{
                            alignSelf: "flex-start",
                            minHeight: 48,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: Gap.sm,
                            borderRadius: Radius.lg,
                            backgroundColor: Palette.cyan,
                            paddingHorizontal: Pad.base,
                            opacity: productChange.isPending || (displayedChange.requiresRenewalSelection && renewalDivisionIds.length !== displayedChange.target.capacity) ? 0.5 : 1,
                          }}
                        >
                          {productChange.isPending ? <ActivityIndicator size="small" color={Palette.onAccent} /> : null}
                          <Text style={{ color: Palette.onAccent, fontFamily: Fonts.semiBold, fontSize: 13 }}>
                              Revisar y confirmar
                          </Text>
                        </Pressable>
                      ) : null}
                      {displayedChange.recovered
                        && displayedChange.operationStatus === "SECOND_STEP_PENDING"
                        && displayedChange.operationId
                        && !displayedChange.activeAttempt
                         && billingState.nextAction === "SCHEDULE_PERIOD_CHANGE"
                         && displayedChange.timing !== "TWO_STEP"
                        && sandboxRuntimeEligible ? (
                        <Pressable
                          accessibilityRole="button"
                          disabled={productChange.isPending}
                          onPress={() => setPendingChangeStep("FINAL")}
                          style={{
                            alignSelf: "flex-start",
                            minHeight: 40,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: Gap.sm,
                            borderRadius: Radius.lg,
                            backgroundColor: Palette.playoff,
                            paddingHorizontal: Pad.base,
                            opacity: productChange.isPending ? 0.5 : 1,
                          }}
                        >
                          {productChange.isPending ? <ActivityIndicator size="small" color={Palette.onAccent} /> : null}
                          <Text style={{ color: Palette.onAccent, fontFamily: Fonts.semiBold, fontSize: 13 }}>
                            Confirmar pago {displayedChange.target ? billingIntervalLabel(displayedChange.target.billingInterval).toLowerCase() : "elegido"}
                          </Text>
                        </Pressable>
                      ) : null}
                      {displayedChange.recovered
                        && displayedChange.operationStatus === "SECOND_STEP_PENDING"
                        && displayedChange.operationId
                        && !displayedChange.activeAttempt ? (
                        <Pressable
                          accessibilityRole="button"
                          disabled={abandonChange.isPending}
                          onPress={() => setConfirmAbandonChangeId(displayedChange.operationId)}
                          style={{
                            alignSelf: "flex-start",
                            minHeight: 36,
                            justifyContent: "center",
                            borderRadius: Radius.lg,
                            borderWidth: 1,
                            borderColor: Palette.danger,
                            paddingHorizontal: Pad.md,
                            opacity: abandonChange.isPending ? 0.5 : 1,
                          }}
                        >
                          <Text style={{ color: Palette.danger, fontFamily: Fonts.semiBold, fontSize: 12 }}>
                            Mantener pago {displayedChange.firstStep ? billingIntervalLabel(displayedChange.firstStep.billingInterval).toLowerCase() : "actual"}
                          </Text>
                        </Pressable>
                      ) : null}
                    </>
                  ) : (
                    <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19 }}>
                      {billingChangeIneligibleNotice(displayedChange.reason)}
                    </Text>
                  )}
                </View>
              ) : null}
            </View>
          ) : null}

          {billingState.migrationOverlayActive && !hasActiveSubscription ? (
            <View style={{ backgroundColor: Palette.cyan10, borderRadius: Radius.xl, borderWidth: 1, borderColor: Palette.cyan, padding: Pad.base, gap: Gap.md }}>
              <View style={{ gap: Gap.micro }}>
                <Text style={{ color: Palette.cyan, fontFamily: Fonts.semiBold, fontSize: 14 }}>
                  Elige tu división gratuita
                </Text>
                <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19 }}>
                  {billingState.migrationPaused
                    ? "El plazo está pausado. Conservas acceso mientras resolvemos la operación."
                    : `Puedes cambiar tu elección hasta el ${billingState.migrationDeadline ? new Date(billingState.migrationDeadline).toLocaleDateString() : "final de la transición"}.`}
                </Text>
                <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19 }}>
                  Elige qué división conservarás al terminar la transición si no tienes una suscripción activa.
                </Text>
              </View>
              {(billingState.migrationDivisions ?? []).map((division) => {
                const selected = billingState.migrationSelectedDivisionId === division.id
                return (
                  <Pressable
                    key={division.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected, disabled: selectMigrationDivision.isPending }}
                    disabled={selectMigrationDivision.isPending}
                    onPress={async () => {
                      try {
                        await selectMigrationDivision.mutateAsync(division.id)
                        toast.success("División gratuita seleccionada.")
                      } catch {
                        toast.error("No pudimos guardar la selección.")
                      }
                    }}
                    style={{ flexDirection: "row", alignItems: "center", gap: Gap.md, borderRadius: Radius.lg, borderWidth: 1, borderColor: selected ? Palette.success : Palette.border, padding: Pad.md, opacity: selectMigrationDivision.isPending ? 0.5 : 1 }}
                  >
                    <MaterialIcons name={selected ? "check-circle" : "radio-button-unchecked"} size={21} color={selected ? Palette.success : Palette.cyan} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: Palette.text, fontFamily: Fonts.medium, fontSize: 14 }}>{division.name}</Text>
                      <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 12 }}>{division.leagueName}</Text>
                    </View>
                  </Pressable>
                )
              })}
            </View>
          ) : null}

          {activeCheckout && !hasActiveChangeOperation ? (
            <View style={{ backgroundColor: Palette.warning10, borderRadius: Radius.xl, borderWidth: 1, borderColor: Palette.warning, padding: Pad.base, gap: Gap.sm }}>
              <Text style={{ color: Palette.warning, fontFamily: Fonts.semiBold, fontSize: 14 }}>
                {billingCheckoutTitle(activeCheckout.status)}
              </Text>
              <Text style={{ color: Palette.textSecondary, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19 }}>
                {billingCheckoutNotice(activeCheckout.status)}
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={syncCheckout.isPending}
                onPress={() => void handleSyncCheckout()}
                style={{ alignSelf: "flex-start", minHeight: 38, justifyContent: "center", borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.warning, paddingHorizontal: Pad.md, opacity: syncCheckout.isPending ? 0.5 : 1 }}
              >
                <Text style={{ color: Palette.warning, fontFamily: Fonts.semiBold, fontSize: 12 }}>
                  {syncCheckout.isPending ? "Verificando…" : "Verificar ahora"}
                </Text>
              </Pressable>
               {activeCheckout.status === "VERIFICATION_PENDING" && env.APP_ENV === "preview" ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: showTestTools }} onPress={() => setShowTestTools(!showTestTools)} style={{ minHeight: 44, justifyContent: "center" }}>
                 <Text style={{ color: Palette.textMuted, fontFamily: Fonts.medium, fontSize: 12 }}>{showTestTools ? "Ocultar herramientas de prueba" : "Herramientas de prueba"}</Text>
               </Pressable> : null}
               {showTestTools && activeCheckout.status === "VERIFICATION_PENDING" && env.APP_ENV === "preview" ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={abandonCheckout.isPending || syncCheckout.isPending}
                  onPress={() => setConfirmAbandon(true)}
                  style={{ alignSelf: "flex-start", minHeight: 38, justifyContent: "center", borderRadius: Radius.lg, borderWidth: 1, borderColor: Palette.danger, paddingHorizontal: Pad.md, opacity: abandonCheckout.isPending || syncCheckout.isPending ? 0.5 : 1 }}
                >
                  <Text style={{ color: Palette.danger, fontFamily: Fonts.semiBold, fontSize: 12 }}>
                    Liberar intento sin compra
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {role === "LIGA" && !hasActiveSubscription && !hasActiveChangeOperation && !activeCheckout
            && offeringsQuery.isSuccess && !sandboxPurchasesEnabled ? (
            <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20 }}>Las compras no están disponibles en este momento. Puedes consultar los planes y precios.</Text>
          ) : null}

          {role === "CAPITAN" ? (
            <EmptyState
              icon="sports-soccer"
              message="Primero activa la administración de ligas desde Cuenta para consultar planes de capacidad."
            />
          ) : role === "ADMINISTRADOR" ? (
            <EmptyState
              icon="admin-panel-settings"
              message="Tu cuenta tiene acceso administrativo y no necesita consultar planes de tienda."
            />
          ) : hasActiveSubscription || activeCheckout || hasActiveChangeOperation ? null : !nativePlatform ? (
            <EmptyState
              icon="phone-iphone"
              message="Los precios de App Store y Google Play están disponibles desde iOS o Android."
            />
          ) : catalogQuery.isPending ? (
            <View style={{ paddingVertical: Pad.xxl, alignItems: "center", gap: Gap.md }}>
              <ActivityIndicator color={Palette.cyan} />
              <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans }}>Consultando catálogo…</Text>
            </View>
          ) : catalogQuery.isError ? (
            <ErrorState
              message="No pudimos consultar el catálogo de planes."
              onRetry={() => void catalogQuery.refetch()}
            />
          ) : !catalog?.available || !catalog.release ? (
            <EmptyState
              icon="inventory-2"
              message="Los planes no están disponibles por el momento."
            />
          ) : !billingState.revenueCatAppUserId ? (
            <EmptyState
              icon="sync-problem"
              message="Los precios están temporalmente indisponibles mientras preparamos tu cuenta de facturación."
            />
          ) : offeringsQuery.isPending ? (
            <View style={{ paddingVertical: Pad.xxl, alignItems: "center", gap: Gap.md }}>
              <ActivityIndicator color={Palette.cyan} />
              <Text style={{ color: Palette.textMuted, fontFamily: Fonts.sans }}>Consultando precios de tu tienda…</Text>
            </View>
          ) : offeringsQuery.isError ? (
            <ErrorState
              message="No pudimos consultar los precios de tu tienda."
              onRetry={() => void offeringsQuery.refetch()}
            />
          ) : offeringsQuery.data ? (
            <BillingPurchasePlan key={activeCapacity} capacity={activeCapacity}
              period={selectedOffering?.periods.find((period) => period.billingInterval === "MONTHLY")}
              onCapacityChange={setSelectedCapacity} divisions={divisionsQuery.data}
              divisionsLoading={divisionsQuery.isPending} divisionsError={divisionsQuery.isError}
              onRetryDivisions={() => void divisionsQuery.refetch()}
              selectedDivisionIds={selectedDivisionIds} fixedDivisionId={fixedDivisionId}
              onToggleDivision={toggleDivision} selectionFits={selectionFitsCapacity}
              canPurchase={sandboxPurchasesEnabled} busy={sandboxPurchase.isPending}
              onPurchase={setPendingPurchase} />
          ) : null}
          {role === "LIGA" ? <BillingHelp /> : null}
        </View>
      </PullToRefresh>
      <ConfirmationModal
        visible={pendingPurchase !== null && sandboxPurchasesEnabled}
        title="Confirmar tu plan"
        message={pendingPurchase
          ? `Contratarás capacidad para ${pendingPurchase.capacity} divisiones, ${billingPeriodDisplay(pendingPurchase).label.toLowerCase()}, por ${pendingPurchase.priceString}. Google Play te mostrará el cobro antes de confirmar.`
          : ""}
        highlightText={pendingPurchase?.priceString}
        confirmLabel="Abrir Google Play"
        variant="warning"
        loading={sandboxPurchase.isPending}
        onClose={() => setPendingPurchase(null)}
        onConfirm={() => void handleSandboxPurchase()}
      />
      <ConfirmationModal
        visible={visibleChangeStep !== null}
        title={visibleChangeStep === "FINAL" ? "Confirma la nueva periodicidad" : changePreview?.timing === "DEFERRED" ? "Confirma la reducción de divisiones" : "Confirma el aumento de divisiones"}
        message={visibleChangeStep === "FINAL"
          ? `Ya tienes ${displayedChange?.target?.capacity ?? "más"} divisiones. Confirma el pago ${displayedChange?.target ? billingIntervalLabel(displayedChange.target.billingInterval).toLowerCase() : "elegido"}${displayedTargetPeriod?.status === "AVAILABLE" ? ` por ${displayedTargetPeriod.priceString}` : ""} a partir de tu próxima renovación. No se cobra ahora ni se repite el aumento.`
          : changePreview?.timing !== "TWO_STEP"
            ? `Tu plan de ${changePreview?.target.capacity} divisiones ${changePreview?.timing === "DEFERRED" ? "comenzará en tu próxima renovación" : "se activará al confirmar y verificar el cambio"}. Mantienes el pago ${changePreview?.target ? billingIntervalLabel(changePreview.target.billingInterval).toLowerCase() : "actual"}${displayedTargetPeriod?.status === "AVAILABLE" ? ` de ${displayedTargetPeriod.priceString}` : ""}. ${changePreview?.timing === "DEFERRED" ? "Hasta entonces conservas tu capacidad actual. No se cobra ahora." : "Google Play calculará el ajuste por el tiempo restante."}`
            : `Activa ${displayedChange?.firstStep?.capacity ?? "más"} divisiones con pago ${displayedChange?.firstStep ? billingIntervalLabel(displayedChange.firstStep.billingInterval).toLowerCase() : "actual"}${displayedFirstStepPeriod?.status === "AVAILABLE" ? ` de ${displayedFirstStepPeriod.priceString}` : ""}. Google Play calculará el ajuste por el tiempo restante. Después confirmarás el pago ${displayedChange?.target ? billingIntervalLabel(displayedChange.target.billingInterval).toLowerCase() : "elegido"} para tu próxima renovación.`}
        highlightText={visibleChangeStep === "FINAL"
          ? displayedTargetPeriod?.status === "AVAILABLE" ? displayedTargetPeriod.priceString : undefined
          : displayedFirstStepPeriod?.status === "AVAILABLE" ? displayedFirstStepPeriod.priceString : undefined}
        confirmLabel={visibleChangeStep === "FINAL" ? "Confirmar en Google Play" : "Continuar en Google Play"}
        cancelLabel={visibleChangeStep === "FINAL" ? "Más tarde" : "Volver"}
        variant="warning"
        loading={productChange.isPending}
        onClose={() => { continuation.dismiss(); setPendingChangeStep(null) }}
        onConfirm={() => void handleProductChange()}
      />
      <ConfirmationModal
        visible={confirmAbandon}
        title="Liberar intento sin compra"
        message="El servidor volverá a consultar RevenueCat y solo liberará el intento si pasó la ventana de seguridad y no existe evidencia de compra. No continúes si viste un cobro o una confirmación de Google Play."
        confirmLabel="Revisar y liberar"
        variant="danger"
        loading={abandonCheckout.isPending}
        onClose={() => setConfirmAbandon(false)}
        onConfirm={() => void handleAbandonCheckout()}
      />
      <ConfirmationModal
        visible={confirmAbandonChangeId === activeChangeOperation?.id
          && activeChangeOperation?.status === "SECOND_STEP_PENDING"
          && !activeChangeOperation.activeAttempt}
        title="Mantener tu periodicidad actual"
        message={`Conservarás tus ${activeChangeOperation?.firstStep?.capacity ?? "actuales"} divisiones con pago ${activeChangeOperation?.firstStep ? billingIntervalLabel(activeChangeOperation.firstStep.billingInterval).toLowerCase() : "actual"}. No se programará la nueva periodicidad.`}
        confirmLabel="Mantener plan actual"
        variant="danger"
        loading={abandonChange.isPending}
        onClose={() => setConfirmAbandonChangeId(null)}
        onConfirm={() => void handleAbandonChange()}
      />
    </View>
  )
}
