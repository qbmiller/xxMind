import type { MindDocument } from "../../domain/document/types"
import { NotesEditor } from "../metadata/NotesEditor"

interface NotesPanelProps {
  document: MindDocument
  selectedNodeIds: string[]
  onChange: (nodeId: string, notesMarkdown: string) => void
}

export function NotesPanel({
  document,
  selectedNodeIds,
  onChange,
}: NotesPanelProps) {
  const selectedNode =
    selectedNodeIds.length === 1 ? document.nodes[selectedNodeIds[0]] : undefined

  return (
    <section className="inspector-panel" aria-label="备注设置">
      <span className="field-label">Markdown 备注</span>
      <NotesEditor
        value={selectedNode?.notesMarkdown ?? ""}
        disabled={!selectedNode}
        onCommit={(value) => {
          if (selectedNode) {
            onChange(selectedNode.id, value)
          }
        }}
      />
    </section>
  )
}
