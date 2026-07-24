import type { StoreApi } from "zustand/vanilla"
import type { MindDocument } from "../domain/document/types"
import type { DocumentState } from "../state/documentStore"
import type {
  FileFingerprint,
  RecoveryWriteRequest,
} from "../io/recovery"

export type { FileFingerprint } from "../io/recovery"

export interface DocumentGateway {
  saveDocument(
    path: string,
    document: MindDocument,
  ): Promise<FileFingerprint>
  writeRecovery(request: RecoveryWriteRequest): Promise<void>
  removeRecovery(key: string): Promise<void>
  fingerprint(path: string): Promise<FileFingerprint | null>
}

export type CloseChoice = "save" | "discard" | "cancel"
export type CloseResult = "close" | "keep-open" | "needs-save-path"

interface DocumentLifecycleOptions {
  store: StoreApi<DocumentState>
  gateway: DocumentGateway
  recoveryKey: string
  sourcePath: string | null
  sourceFingerprint: FileFingerprint | null
  recoveryDelayMs?: number
  onRecoveryError?: (error: unknown) => void
}

export class ExternalDocumentConflictError extends Error {
  constructor(path: string) {
    super(`The document was changed by another process: ${path}`)
    this.name = "ExternalDocumentConflictError"
  }
}

export class MissingDocumentPathError extends Error {
  constructor() {
    super("The document needs a save path")
    this.name = "MissingDocumentPathError"
  }
}

export interface DocumentLifecycle {
  save(path?: string): Promise<void>
  requestClose(choice: CloseChoice): Promise<CloseResult>
  dispose(): void
}

export function createDocumentLifecycle({
  store,
  gateway,
  recoveryKey,
  sourcePath: initialSourcePath,
  sourceFingerprint: initialSourceFingerprint,
  recoveryDelayMs = 500,
  onRecoveryError = () => undefined,
}: DocumentLifecycleOptions): DocumentLifecycle {
  let sourcePath = initialSourcePath
  let sourceFingerprint = initialSourceFingerprint
  let recoveryTimer: ReturnType<typeof setTimeout> | null = null

  const removeRecovery = async () => {
    await gateway.removeRecovery(recoveryKey)
  }

  const writeRecovery = async () => {
    if (!store.getState().isDirty) {
      return
    }
    await gateway.writeRecovery({
      key: recoveryKey,
      sourcePath,
      sourceFingerprint,
      writtenAtUnixMs: Date.now(),
      document: structuredClone(store.getState().document),
    })
  }

  const unsubscribe = store.subscribe((state, previous) => {
    if (state.document === previous.document && state.isDirty === previous.isDirty) {
      return
    }
    if (state.document.id !== previous.document.id) {
      sourcePath = null
      sourceFingerprint = null
    }
    if (recoveryTimer) {
      clearTimeout(recoveryTimer)
    }
    if (!state.isDirty) {
      recoveryTimer = null
      return
    }
    recoveryTimer = setTimeout(() => {
      recoveryTimer = null
      void writeRecovery().catch(onRecoveryError)
    }, recoveryDelayMs)
  })

  const save = async (path = sourcePath ?? undefined) => {
    if (!path) {
      throw new MissingDocumentPathError()
    }

    if (path === sourcePath && sourceFingerprint) {
      const diskFingerprint = await gateway.fingerprint(path)
      if (!fingerprintsEqual(diskFingerprint, sourceFingerprint)) {
        throw new ExternalDocumentConflictError(path)
      }
    }

    const savedFingerprint = await gateway.saveDocument(
      path,
      store.getState().document,
    )
    sourcePath = path
    sourceFingerprint = savedFingerprint
    store.getState().markSaved()
    await removeRecovery()
  }

  return {
    save,
    async requestClose(choice) {
      if (!store.getState().isDirty) {
        await removeRecovery()
        return "close"
      }

      switch (choice) {
        case "cancel":
          return "keep-open"
        case "discard":
          await removeRecovery()
          return "close"
        case "save":
          if (!sourcePath) {
            return "needs-save-path"
          }
          await save()
          return "close"
      }
    },
    dispose() {
      unsubscribe()
      if (recoveryTimer) {
        clearTimeout(recoveryTimer)
      }
    },
  }
}

function fingerprintsEqual(
  left: FileFingerprint | null,
  right: FileFingerprint | null,
): boolean {
  if (!left || !right) {
    return left === right
  }
  return (
    left.byteLength === right.byteLength &&
    left.modifiedUnixMs === right.modifiedUnixMs &&
    left.sha256 === right.sha256
  )
}
