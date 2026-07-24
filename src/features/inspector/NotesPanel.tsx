import type { MindDocument } from "../../domain/document/types"

interface NotesPanelProps {
  document: MindDocument
  selectedNodeIds: string[]
}

export function NotesPanel({
  document,
  selectedNodeIds,
}: NotesPanelProps) {
  const selectedNode =
    selectedNodeIds.length === 1 ? document.nodes[selectedNodeIds[0]] : undefined

  return (
    <section className="inspector-panel" aria-label="备注设置">
      <label className="field-label" htmlFor="node-notes">
        Markdown 备注
      </label>
      <textarea
        id="node-notes"
        className="notes-input"
        value={selectedNode?.notesMarkdown ?? ""}
        placeholder={selectedNode ? "添加备注…" : "选择一个节点"}
        disabled={!selectedNode}
        readOnly
      />
    </section>
  )
}
