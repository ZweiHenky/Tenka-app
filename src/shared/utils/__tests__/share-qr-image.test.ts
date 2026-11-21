import { beforeEach, describe, expect, it, vi } from "vitest"
import { shareQrImage } from "../share-qr-image"

const mocks = vi.hoisted(() => ({ available: vi.fn(), share: vi.fn(), write: vi.fn(), paths: [] as string[] }))

vi.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  File: class {
    uri: string
    constructor(parent: string, name: string) {
      this.uri = `${parent}/${name}`
      mocks.paths.push(this.uri)
    }
    write = mocks.write
  },
}))

vi.mock("expo-sharing", () => ({ isAvailableAsync: mocks.available, shareAsync: mocks.share }))

describe("shareQrImage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.paths.length = 0
    mocks.available.mockResolvedValue(true)
    mocks.share.mockResolvedValue(undefined)
  })

  it("writes PNG bytes as base64 and shares the local image, including normal chooser dismissal", async () => {
    await expect(shareQrImage("iVBORw0KGgo=", "Liga Centro")).resolves.toBeUndefined()
    expect(mocks.write).toHaveBeenCalledWith("iVBORw0KGgo=", { encoding: "base64" })
    expect(mocks.share).toHaveBeenCalledWith(mocks.paths[0], {
      mimeType: "image/png", UTI: "public.png", dialogTitle: "Liga Centro",
    })
  })

  it("keeps separate image files so a later share cannot overwrite one still being read", async () => {
    await shareQrImage("first", "Primera")
    await shareQrImage("second", "Segunda")
    expect(mocks.paths[0]).not.toBe(mocks.paths[1])
  })

  it("does not create an image when sharing is unavailable", async () => {
    mocks.available.mockResolvedValue(false)
    await expect(shareQrImage("image", "Liga")).rejects.toThrow()
    expect(mocks.write).not.toHaveBeenCalled()
    expect(mocks.share).not.toHaveBeenCalled()
  })

  it("does not pass an empty export to another application", async () => {
    await expect(shareQrImage("", "Liga")).rejects.toThrow()
    expect(mocks.share).not.toHaveBeenCalled()
  })
})
