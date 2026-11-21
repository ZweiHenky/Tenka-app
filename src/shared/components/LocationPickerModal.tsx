import { View, Text, TouchableOpacity, Keyboard, Platform, ActivityIndicator } from "react-native"
import { useCallback, useEffect, useRef, useState } from "react"
import GooglePlacesTextInput, { type GooglePlacesTextInputRef, type Place, type PlaceDetailsFields } from "react-native-google-places-textinput"
import { Radius, Pad, Gap, usePalette, Fonts } from "@/constants/theme"
import { env } from "@/infrastructure/config/env"
import { resolveGooglePlacesConfig } from "@/infrastructure/config/google-places"
import AppBottomSheetModal from "./AppBottomSheetModal"

interface PlaceResult {
  texto: string
  lat: number
  lng: number
  estado: string
  municipio: string
  nombreCompleto: string
}

interface Props {
  visible: boolean
  currentText?: string
  onSelect: (place: PlaceResult) => void
  onClose: () => void
}

const DETAILS_FIELDS = ["addressComponents", "formattedAddress", "location", "displayName"]

interface AddressComponent {
  longText?: string
  types?: string[]
}

interface PlaceDetails extends PlaceDetailsFields {
  addressComponents?: AddressComponent[]
  formattedAddress?: string
  location?: { latitude?: number; longitude?: number }
}

async function fetchDetails(placeId: string, apiKey: string, applicationHeaders?: Record<string, string>): Promise<PlaceDetails | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const ac = new AbortController()
      const timer = setTimeout(() => ac.abort(), 8000)
      const res = await fetch(`https://places.googleapis.com/v1/places/${placeId}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": DETAILS_FIELDS.join(","),
          ...applicationHeaders,
        },
        signal: ac.signal,
      })
      clearTimeout(timer)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data: PlaceDetails & { error?: { message?: string } } = await res.json()
      if (data.error) throw new Error(data.error.message)
      return data
    } catch {
      if (attempt === 2) return null
    }
  }
  return null
}

function extractComp(components: AddressComponent[], type: string): string {
  return components.find((component) => component.types?.includes(type))?.longText?.trim() ?? ""
}

export default function LocationPickerModal({ visible, currentText, onSelect, onClose }: Props) {
  const Palette = usePalette()
  const [keyboardH, setKeyboardH] = useState(0)
  const [selecting, setSelecting] = useState(false)
  const [error, setError] = useState("")
  const inputRef = useRef<GooglePlacesTextInputRef>(null)
  const focusFrameRef = useRef<number | null>(null)
  const placesConfig = resolveGooglePlacesConfig(Platform.OS === "android" ? "android" : Platform.OS === "ios" ? "ios" : "web", env)

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) => setKeyboardH(e.endCoordinates.height))
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardH(0))
    return () => {
      show.remove()
      hide.remove()
      if (focusFrameRef.current !== null) cancelAnimationFrame(focusFrameRef.current)
    }
  }, [])

  useEffect(() => {
    if (visible) {
      Keyboard.dismiss()
      return
    }
    if (focusFrameRef.current !== null) cancelAnimationFrame(focusFrameRef.current)
    focusFrameRef.current = null
    inputRef.current?.blur()
  }, [visible])

  const handlePresented = useCallback(() => {
    if (focusFrameRef.current !== null) cancelAnimationFrame(focusFrameRef.current)
    focusFrameRef.current = requestAnimationFrame(() => {
      focusFrameRef.current = null
      inputRef.current?.focus()
    })
  }, [])

  const handleClose = () => {
    if (focusFrameRef.current !== null) cancelAnimationFrame(focusFrameRef.current)
    focusFrameRef.current = null
    inputRef.current?.blur()
    Keyboard.dismiss()
    setSelecting(false)
    setError("")
    onClose()
  }

  const handleSelect = async (place: Place) => {
    if (selecting) return
    setError("")
    setSelecting(true)

    try {
      let details: PlaceDetails | null | undefined = place.details as PlaceDetails | undefined
      if (!details && place.placeId) {
        details = await fetchDetails(place.placeId, placesConfig.apiKey, placesConfig.headers)
      }

      if (!details) {
        setError("No se pudieron obtener los datos de esta ubicación. Verifica tu conexión e intenta de nuevo.")
        return
      }

      const ac = details.addressComponents || []
      const estado = extractComp(ac, "administrative_area_level_1") || "No disponible"
      const municipio = extractComp(ac, "locality") || extractComp(ac, "administrative_area_level_2") || "No disponible"
      const lat = details.location?.latitude
      const lng = details.location?.longitude

      if (typeof lat !== "number" || !Number.isFinite(lat) || typeof lng !== "number" || !Number.isFinite(lng)) {
        setError("No se pudo determinar la ubicación exacta. Intenta con otra dirección.")
        return
      }

      const st = place.structuredFormat
      const texto = st?.secondaryText
        ? `${st.mainText.text}, ${st.secondaryText.text}`
        : st?.mainText?.text ?? details.formattedAddress ?? ""

      onSelect({ texto, lat, lng, estado, municipio, nombreCompleto: details.formattedAddress || texto })
      handleClose()
    } finally {
      setSelecting(false)
    }
  }

  return (
    <AppBottomSheetModal visible={visible} onClose={handleClose} onPresented={handlePresented} title="Ubicación" snapPoints={["85%"]} scrollable={false} enableContentPanningGesture={false}>
      <View style={{ gap: Gap.md, marginBottom: keyboardH }}>
        {currentText ? (
          <Text style={{ fontSize: 13, color: Palette.textMuted, fontFamily: Fonts.medium, marginTop: Gap.sm }}>Actual: {currentText}</Text>
        ) : null}
        <GooglePlacesTextInput
          ref={inputRef}
          apiKey={placesConfig.apiKey}
          proxyUrl={placesConfig.autocompleteUrl}
          proxyHeaders={placesConfig.headers}
          detailsProxyUrl={placesConfig.detailsUrl}
          detailsProxyHeaders={placesConfig.headers}
          placeHolderText="Ej: Estadio Azteca"
          fetchDetails
          detailsFields={DETAILS_FIELDS}
          onPlaceSelect={handleSelect}
          includedRegionCodes={["mx"]}
          scrollEnabled
          nestedScrollEnabled
          suggestionTextProps={{
            mainTextNumberOfLines: 2,
            secondaryTextNumberOfLines: 2,
          }}
          style={{
            input: {
              color: Palette.text,
              backgroundColor: Palette.surfaceLight,
              fontSize: 15,
            },
            placeholder: { color: Palette.textMuted },
            suggestionsContainer: {
              backgroundColor: Palette.dark,
            },
            suggestionsList: {
              backgroundColor: Palette.dark,
            },
            suggestionItem: {
              paddingVertical: Pad.md,
              paddingHorizontal: Pad.base,
              borderBottomWidth: 1,
              borderBottomColor: Palette.border,
              backgroundColor: Palette.dark,
            },
            suggestionText: {
              main: { fontSize: 15, fontFamily: Fonts.semiBold, color: Palette.text },
              secondary: { fontSize: 13, color: Palette.textSecondary, marginTop: 2 },
            },
          }}
        />
        {selecting ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: Gap.sm }}>
            <ActivityIndicator size="small" color={Palette.cyan} />
            <Text style={{ color: Palette.textSecondary, fontSize: 14 }}>Obteniendo datos de la ubicación...</Text>
          </View>
        ) : null}
        {error ? (
          <Text style={{ color: Palette.danger, fontSize: 13, fontFamily: Fonts.medium }}>{error}</Text>
        ) : null}
        <TouchableOpacity onPress={handleClose} disabled={selecting} style={{ paddingVertical: Pad.md, borderRadius: Radius.md, backgroundColor: Palette.danger10, borderWidth: 1, borderColor: Palette.danger, alignItems: "center", opacity: selecting ? 0.5 : 1 }}>
          <Text style={{ color: Palette.danger, fontFamily: Fonts.medium, fontSize: 15 }}>Cancelar</Text>
        </TouchableOpacity>
      </View>
    </AppBottomSheetModal>
  )
}
