import { afterEach, describe, expect, it, vi } from "vitest"
import { createMindDocument } from "../../domain/document/factory"
import { editNodeText } from "../../domain/commands/nodeCommands"
import { createDocumentStore } from "../../state/documentStore"
import {
  createDocumentLifecycle,
  ExternalDocumentConflictError,
  type DocumentGateway,
  type FileFingerprint,
} from "../useDocumentLifecycle"

const originalFingerprint: FileFingerprint = {
  byteLength: 120,
  modifiedUnixMs: 100,
  sha256: "original",
}

function setup() {
  const store = createDocumentStore(
    createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    }),
  )
  const calls = {
    saves: [] as string[],
    recoveries: [] as string[],
    removals: [] as string[],
  }
  let diskFingerprint: FileFingerprint | null = originalFingerprint
  const gateway: DocumentGateway = {
    async saveDocument(path) {
      calls.saves.push(path)
      diskFingerprint = {
        byteLength: 200,
        modifiedUnixMs: 200,
        sha256: "saved",
      }
      return diskFingerprint
    },
    async writeRecovery(request) {
      calls.recoveries.push(request.key)
    },
    async removeRecovery(key) {
      calls.removals.push(key)
    },
    async fingerprint() {
      return diskFingerprint
    },
  }
  const lifecycle = createDocumentLifecycle({
    store,
    gateway,
    recoveryKey: "doc-1",
    sourcePath: "/documents/map.xxmind",
    sourceFingerprint: originalFingerprint,
    recoveryDelayMs: 50,
  })

  return {
    store,
    calls,
    lifecycle,
    setDiskFingerprint(value: FileFingerprint | null) {
      diskFingerprint = value
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe("document lifecycle", () => {
  it("writes recovery data after editing without saving the source", async () => {
    vi.useFakeTimers()
    const { store, calls, lifecycle } = setup()

    store.getState().execute(editNodeText("root-1", "只写恢复区"))
    await vi.advanceTimersByTimeAsync(50)

    expect(calls.recoveries).toEqual(["doc-1"])
    expect(calls.saves).toEqual([])
    lifecycle.dispose()
  })

  it("saves only after an explicit save request", async () => {
    const { store, calls, lifecycle } = setup()
    store.getState().execute(editNodeText("root-1", "明确保存"))

    await lifecycle.save()

    expect(calls.saves).toEqual(["/documents/map.xxmind"])
    expect(store.getState().isDirty).toBe(false)
    expect(calls.removals).toContain("doc-1")
    lifecycle.dispose()
  })

  it("never saves an imported document over the previous source path", async () => {
    const { store, calls, lifecycle } = setup()
    const imported = createMindDocument({
      documentId: "imported-doc",
      rootId: "imported-root",
    })

    store.getState().loadImportedDocument(imported)

    await expect(lifecycle.requestClose("save")).resolves.toBe(
      "needs-save-path",
    )
    expect(calls.saves).toEqual([])
    lifecycle.dispose()
  })

  it("discards changes on close without writing the source", async () => {
    const { store, calls, lifecycle } = setup()
    store.getState().execute(editNodeText("root-1", "不保存"))

    await expect(lifecycle.requestClose("discard")).resolves.toBe("close")
    expect(calls.saves).toEqual([])
    expect(calls.removals).toContain("doc-1")
    lifecycle.dispose()
  })

  it("keeps the window open when close is cancelled", async () => {
    const { store, calls, lifecycle } = setup()
    store.getState().execute(editNodeText("root-1", "取消关闭"))

    await expect(lifecycle.requestClose("cancel")).resolves.toBe("keep-open")
    expect(calls.saves).toEqual([])
    expect(calls.removals).toEqual([])
    lifecycle.dispose()
  })

  it("refuses to overwrite a source changed by another process", async () => {
    const { store, calls, lifecycle, setDiskFingerprint } = setup()
    store.getState().execute(editNodeText("root-1", "本地修改"))
    setDiskFingerprint({
      byteLength: 999,
      modifiedUnixMs: 500,
      sha256: "external",
    })

    await expect(lifecycle.save()).rejects.toBeInstanceOf(
      ExternalDocumentConflictError,
    )
    expect(calls.saves).toEqual([])
    lifecycle.dispose()
  })
})
