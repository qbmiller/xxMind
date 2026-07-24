import { ChevronDown, PanelRight, Share2 } from "lucide-react"
import { useMemo } from "react"
import { useStore } from "zustand"
import { moveRootTopic } from "../domain/commands/rootCommands"
import { createMindDocument } from "../domain/document/factory"
import { MindCanvas } from "../features/canvas/MindCanvas"
import { createDocumentStore } from "../state/documentStore"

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

  return (
    <main className="app-shell">
      <header className="toolbar">
        <button className="icon-button view-button" type="button" title="切换视图">
          <span className="view-mark" aria-hidden="true" />
          <ChevronDown size={14} strokeWidth={1.75} />
          <span className="sr-only">切换视图</span>
        </button>
        <div className="document-title">
          <strong>{document.title}</strong>
          <span>{isDirty ? "已修改" : "未保存"}</span>
        </div>
        <div className="toolbar-actions">
          <button className="icon-button" type="button" title="分享">
            <Share2 size={18} strokeWidth={1.65} />
            <span className="sr-only">分享</span>
          </button>
          <button className="icon-button is-active" type="button" title="检查器">
            <PanelRight size={18} strokeWidth={1.65} />
            <span className="sr-only">检查器</span>
          </button>
        </div>
      </header>
      <section className="workspace" aria-label="思维导图编辑区">
        <MindCanvas
          document={document}
          onRootMove={(rootId, position) => {
            store.getState().execute(moveRootTopic(rootId, position))
          }}
        />
        <aside className="inspector" aria-label="检查器">
          <div className="inspector-tabs" role="tablist" aria-label="检查器面板">
            <button className="inspector-tab is-selected" role="tab" type="button">
              样式
            </button>
            <button className="inspector-tab" role="tab" type="button">
              备注
            </button>
            <button className="inspector-tab" role="tab" type="button">
              标签
            </button>
            <button className="inspector-tab" role="tab" type="button">
              主题
            </button>
          </div>
          <div className="inspector-empty">
            <span>选择一个节点以编辑样式</span>
          </div>
        </aside>
      </section>
    </main>
  )
}
