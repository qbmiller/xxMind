import { describe, expect, it } from "vitest"
import { importImageFile } from "../imageImport"

describe("image import", () => {
  it("hashes image bytes and never persists the source path", async () => {
    const file = new File(
      [new Uint8Array([1, 2, 3])],
      "../../private/roadmap.png",
      { type: "image/png" },
    )

    const imported = await importImageFile(file)

    expect(imported.asset).toEqual({
      id: "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81",
      mediaType: "image/png",
      fileName: "roadmap.png",
      byteLength: 3,
      sha256: "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81",
    })
    expect(imported.nativeAsset.path).toBe(
      "assets/039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81.png",
    )
    expect(imported.nativeAsset.bytes).toEqual([1, 2, 3])
    expect(JSON.stringify(imported)).not.toContain("../../private")
  })
})
