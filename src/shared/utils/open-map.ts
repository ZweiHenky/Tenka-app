import { Alert, Linking, Platform } from "react-native"
import { googleMapsUrl, mapDestination, type MapLocation } from "./maps-url"

export function openMap(location: MapLocation, address: string) {
  const destination = mapDestination(location, address)
  if (!destination) {
    Alert.alert("Ubicación no disponible", "La liga todavía no tiene una dirección.")
    return
  }
  const launch = async (url: string) => {
    try {
      await Linking.openURL(url)
    } catch {
      Alert.alert("No se pudo abrir el mapa", "Inténtalo de nuevo en unos momentos.")
    }
  }
  const google = () => void launch(googleMapsUrl(location, address))
  if (Platform.OS !== "ios") return google()

  // A native alert also works on iPad without a popover anchor.
  Alert.alert("Cómo llegar", "Elige dónde abrir la ubicación de la liga.", [
    { text: "Apple Maps", onPress: () => void launch(`https://maps.apple.com/?daddr=${encodeURIComponent(destination)}`) },
    { text: "Google Maps", onPress: google },
    { text: "Cancelar", style: "cancel" },
  ])
}
