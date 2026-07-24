import { useMemo, useState } from "react"
import { useStore } from "zustand"
import { moveRootTopic } from "../domain/commands/rootCommands"
import { setNodeStyle } from "../domain/commands/styleCommands"
import { setDocumentTheme } from "../domain/commands/themeCommands"
import { createMindDocument } from "../domain/document/factory"
import type { DocumentViewState } from "../domain/document/types"
import { MindCanvas } from "../features/canvas/MindCanvas"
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
        <MindCanvas
          document={document}
          onSelectionChange={setSelectedNodeIds}
          onRootMove={(rootId, position) => {
            store.getState().execute(moveRootTopic(rootId, position))
          }}
        />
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
