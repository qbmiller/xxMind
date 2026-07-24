import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  save: vi.fn(),
}))

vi.mock("@tauri-apps/api/core", () => ({
  invoke: mocks.invoke,
}))
vi.mock("@tauri-apps/plugin-dialog", () => ({
  save: mocks.save,
}))

import {
  exportFileName,
  saveNativeExportFile,
} from "../nativeExport"

describe("native export writes", () => {
  beforeEach(() => {
    mocks.invoke.mockReset()
    mocks.save.mockReset()
    vi.restoreAllMocks()
  })

  it("does nothing when the native save dialog is cancelled", async () => {
    mocks.save.mockResolvedValue(null)

    await expect(
      saveNativeExportFile({
        title: "导出",
        defaultPath: "map.svg",
        extension: ".svg",
        mediaType: "image/svg+xml",
        bytes: new Uint8Array([1]),
      }),
    ).resolves.toBe(false)
    expect(mocks.invoke).not.toHaveBeenCalled()
  })

  it("retries with replacement only after explicit confirmation", async () => {
    mocks.save.mockResolvedValue("/tmp/map.svg")
    mocks.invoke
      .mockRejectedValueOnce(new Error("export destination already exists"))
      .mockResolvedValueOnce(undefined)
    vi.spyOn(window, "confirm").mockReturnValue(true)

    await expect(
      saveNativeExportFile({
        title: "导出",
        defaultPath: "map.svg",
        extension: ".svg",
        mediaType: "image/svg+xml",
        bytes: new Uint8Array([1, 2]),
      }),
    ).resolves.toBe(true)

    expect(mocks.invoke).toHaveBeenNthCalledWith(
      1,
      "write_export_file",
      expect.objectContaining({
        request: expect.objectContaining({ replace: false }),
      }),
    )
    expect(mocks.invoke).toHaveBeenNthCalledWith(
      2,
      "write_export_file",
      expect.objectContaining({
        request: expect.objectContaining({ replace: true }),
      }),
    )
  })

  it("sends structured sidecar assets with the primary file", async () => {
    mocks.save.mockResolvedValue("/tmp/map.md")
    mocks.invoke.mockResolvedValue(undefined)

    await saveNativeExportFile({
      title: "导出 Markdown",
      defaultPath: "map.md",
      extension: ".md",
      mediaType: "text/markdown",
      bytes: new TextEncoder().encode("# map"),
      attachments: [
        {
          path: "assets/image-id/图.png",
          bytes: new Uint8Array([1, 2, 3]),
        },
      ],
    })

    expect(mocks.invoke).toHaveBeenCalledWith(
      "write_export_file",
      expect.objectContaining({
        request: expect.objectContaining({
          sidecars: [
            {
              path: "assets/image-id/图.png",
              bytes: [1, 2, 3],
            },
          ],
        }),
      }),
    )
  })

  it("creates filesystem-safe default names", () => {
    expect(exportFileName('发布:/计划?"', ".pdf")).toBe(
      "发布--计划--.pdf",
    )
  })
})
