export type MapLocation = { lat?: number | null; lng?: number | null } | null | undefined

export function mapDestination(location: MapLocation, address: string): string {
  const lat = location?.lat
  const lng = location?.lng
  const hasCoordinates = typeof lat === "number" && Number.isFinite(lat) && lat >= -90 && lat <= 90
    && typeof lng === "number" && Number.isFinite(lng) && lng >= -180 && lng <= 180
  return hasCoordinates ? `${lat},${lng}` : address.trim()
}

export function googleMapsUrl(location: MapLocation, address: string): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(mapDestination(location, address))}`
}
