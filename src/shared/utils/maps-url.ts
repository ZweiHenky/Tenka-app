export function googleMapsUrl(location: { lat?: number | null; lng?: number | null } | null | undefined, address: string): string {
  const lat = location?.lat
  const lng = location?.lng
  const hasCoordinates = typeof lat === "number" && Number.isFinite(lat) && lat >= -90 && lat <= 90
    && typeof lng === "number" && Number.isFinite(lng) && lng >= -180 && lng <= 180
  const query = hasCoordinates ? `${lat},${lng}` : address
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}`
}
