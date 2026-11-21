import { describe, expect, it } from "vitest"
import { googleMapsUrl } from "./maps-url"

describe("googleMapsUrl", () => {
  it("opens the selected coordinates instead of searching the address", () => {
    const url = new URL(googleMapsUrl({ lat: 19.4326, lng: -99.1332 }, "Dirección sin municipio"))
    expect(url.searchParams.get("q")).toBe("19.4326,-99.1332")
  })

  it("accepts zero as a valid coordinate", () => {
    expect(new URL(googleMapsUrl({ lat: 0, lng: 0 }, "Centro")).searchParams.get("q")).toBe("0,0")
  })

  it.each([undefined, null, {}, { lat: 19 }, { lat: NaN, lng: 0 }, { lat: 91, lng: 0 }, { lat: 0, lng: -181 }])(
    "uses the encoded address when coordinates are unavailable or invalid: %o", (location) => {
      expect(new URL(googleMapsUrl(location, "Cancha #2 & Centro")).searchParams.get("q")).toBe("Cancha #2 & Centro")
    },
  )
})
