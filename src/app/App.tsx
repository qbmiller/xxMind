import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react"
import { useStore } from "zustand"
import { pasteClipboardContent } from "../domain/commands/clipboardCommands"
import { editNodeText } from "../domain/commands/nodeCommands"
import { moveRootTopic } from "../domain/commands/rootCommands"
import { setNodeStyle } from "../domain/commands/styleCommands"
import { setDocumentTheme } from "../domain/commands/themeCommands"
import { createMindDocument } from "../domain/document/factory"
import type { DocumentViewState } from "../domain/document/types"
import { MindCanvas } from "../features/canvas/MindCanvas"
import {
  createClipboardBundle,
  parseClipboardContent,
  readClipboardContent,
  writeClipboardBundle,
} from "../features/clipboard/clipboard"
import { resolveKeyboardAction } from "../features/editor/keyboardCommands"
import { OutlineView } from "../features/outline/OutlineView"
import { createDocumentStore } from "../state/documentStore"
import { Inspector } from "./shell/Inspector"
import { StatusBar } from "./shell/StatusBar"
import { Toolbar } from "./shell/Toolbar"
import { ViewMenu } from "./shell/ViewMenu"
import "./shell/shell.css"

export function App() {
  const store = useMemo(
    () =>
      createDocumentStore(
        createMindDocument({
          documentId: crypto.randomUUID(),
          rootId: crypto.randomUUID(),
        }),
      ),
    [],
  )
  const document = useStore(store, (state) => state.document)
  const isDirty = useStore(store, (state) => state.isDirty)
  const canUndo = useStore(store, (state) => state.canUndo)
  const canRedo = useStore(store, (state) => state.canRedo)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const [viewMode, setViewMode] = useState<DocumentViewState["mode"]>(
    document.view.mode,
  )
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([])
  const handleSelectionChange = useCallback((nodeIds: string[]) => {
    setSelectedNodeIds((current) =>
      equalNodeIds(current, nodeIds) ? current : nodeIds,
    )
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isTextEntryTarget(event.target)) {
        return
      }
      const modifier = event.metaKey || event.ctrlKey
      if (modifier && event.key.toLowerCase() === "z") {
        event.preventDefault()
        if (event.shiftKey) {
          store.getState().redo()
        } else {
          store.getState().undo()
        }
        return
      }
      if (modifier && event.key.toLowerCase() === "c") {
        if (selectedNodeIds.length === 0) {
          return
        }
        event.preventDefault()
        void writeClipboardBundle(
          createClipboardBundle(document, selectedNodeIds),
        ).catch(() => undefined)
        return
      }
      if (modifier && event.key.toLowerCase() === "v") {
        const targetNodeId =
          selectedNodeIds[0] ?? document.roots[0]?.nodeId
        if (!targetNodeId) {
          return
        }
        event.preventDefault()
        void readClipboardContent()
          .then((content) => {
            const pasted = parseClipboardContent(content, targetNodeId)
            if (pasted.nodes.length === 0) {
              return
            }
            store
              .getState()
              .execute(
                pasteClipboardContent(
                  pasted.nodes,
                  pasted.associations,
                  pasted.summaries,
                ),
              )
            handleSelectionChange(
              pasted.nodes
                .filter((node) => node.parentId === targetNodeId)
                .map((node) => node.id),
            )
          })
          .catch(() => undefined)
        return
      }
      if (modifier || selectedNodeIds.length !== 1) {
        return
      }
      if (isCommandControlTarget(event.target)) {
        return
      }

      const action = resolveKeyboardAction(
        document,
        selectedNodeIds[0],
        event,
      )
      if (!action.handled) {
        return
      }
      event.preventDefault()
      if (action.command) {
        store.getState().execute(action.command)
      }
      if (action.selectNodeId) {
        handleSelectionChange([action.selectNodeId])
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [document, handleSelectionChange, selectedNodeIds, store])

  return (
    <main className="app-shell">
      <Toolbar
        documentTitle={document.title}
        isDirty={isDirty}
        inspectorOpen={inspectorOpen}
        viewMenuOpen={viewMenuOpen}
        canUndo={canUndo}
        canRedo={canRedo}
        onInspectorToggle={() => setInspectorOpen((open) => !open)}
        onViewMenuToggle={() => setViewMenuOpen((open) => !open)}
        onUndo={() => store.getState().undo()}
        onRedo={() => store.getState().redo()}
      />
      <section
        className={[
          "workspace",
          inspectorOpen ? "" : "workspace--inspector-closed",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label="思维导图编辑区"
      >
        {viewMenuOpen ? (
          <ViewMenu
            mode={viewMode}
            onModeChange={(mode) => {
              setViewMode(mode)
              setViewMenuOpen(false)
            }}
          />
        ) : null}
        {viewMode === "mindmap" ? (
          <MindCanvas
            document={document}
            selectedNodeIds={selectedNodeIds}
            onSelectionChange={handleSelectionChange}
            onNodeTextEdit={(nodeId, value) => {
              store.getState().execute(editNodeText(nodeId, value))
            }}
            onRootMove={(rootId, position) => {
              store.getState().execute(moveRootTopic(rootId, position))
            }}
          />
        ) : (
          <OutlineView
            document={document}
            selectedNodeIds={selectedNodeIds}
            onSelectionChange={handleSelectionChange}
            onCommand={(command) => store.getState().execute(command)}
          />
        )}
        {inspectorOpen ? (
          <Inspector
            document={document}
            selectedNodeIds={selectedNodeIds}
            onThemeChange={(theme) =>
              store.getState().execute(setDocumentTheme(theme))
            }
            onStyleChange={(patch) => {
              if (selectedNodeIds.length > 0) {
                store
                  .getState()
                  .execute(setNodeStyle(selectedNodeIds, patch))
              }
            }}
          />
        ) : null}
        <StatusBar
          mode={viewMode}
          selectedCount={selectedNodeIds.length}
          nodeCount={Object.keys(document.nodes).length}
        />
      </section>
    </main>
  )
}

function equalNodeIds(left: string[], right: string[]): boolean {
  return (
    left.length === right.length &&
    left.every((nodeId, index) => nodeId === right[index])
  )
}

function isTextEntryTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
}

function isCommandControlTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest("button, a, [role='menuitem'], [role='tab'], [role='radio']") !==
      null
  )
}
