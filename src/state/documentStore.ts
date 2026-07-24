import { createStore, type StoreApi } from "zustand/vanilla"
import type { MindDocument } from "../domain/document/types"
import {
  applyDocumentCommand,
  type DocumentCommand,
} from "../domain/commands/command"
import {
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryState,
} from "../domain/commands/history"

export interface DocumentState {
  document: MindDocument
  isDirty: boolean
  canUndo: boolean
  canRedo: boolean
  execute: (command: DocumentCommand) => void
  undo: () => void
  redo: () => void
  markSaved: () => void
  loadImportedDocument: (document: MindDocument) => void
}

interface InternalDocumentState extends DocumentState {
  history: HistoryState<MindDocument>
}

export function createDocumentStore(
  initialDocument: MindDocument,
): StoreApi<DocumentState> {
  const store = createStore<InternalDocumentState>((set, get) => {
    const history = createHistory(structuredClone(initialDocument))

    return {
      document: history.current.value,
      history,
      isDirty: false,
      canUndo: false,
      canRedo: false,
      execute: (command) => {
        const current = get()
        const nextDocument = applyDocumentCommand(current.document, command)
        const nextHistory = pushHistory(current.history, nextDocument)
        set(toPublicHistoryState(nextHistory))
      },
      undo: () => {
        const nextHistory = undoHistory(get().history)
        set(toPublicHistoryState(nextHistory))
      },
      redo: () => {
        const nextHistory = redoHistory(get().history)
        set(toPublicHistoryState(nextHistory))
      },
      markSaved: () => {
        const current = get()
        const history = {
          ...current.history,
          savedRevision: current.history.current.revision,
        }
        set(toPublicHistoryState(history))
      },
      loadImportedDocument: (document) => {
        const history = createHistory(structuredClone(document))
        history.savedRevision = -1
        set(toPublicHistoryState(history))
      },
    }
  })

  return store
}

function toPublicHistoryState(
  history: HistoryState<MindDocument>,
): Pick<
  InternalDocumentState,
  "document" | "history" | "isDirty" | "canUndo" | "canRedo"
> {
  return {
    document: history.current.value,
    history,
    isDirty: history.current.revision !== history.savedRevision,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  }
}
