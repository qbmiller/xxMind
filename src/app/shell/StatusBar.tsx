import type { DocumentViewState } from "../../domain/document/types"

interface StatusBarProps {
  mode: DocumentViewState["mode"]
  selectedCount: number
  nodeCount: number
}

export function StatusBar({
  mode,
  selectedCount,
  nodeCount,
}: StatusBarProps) {
  return (
    <footer className="status-bar" aria-label="文档状态">
      <span>{mode === "mindmap" ? "思维导图" : "大纲"}</span>
      <span aria-hidden="true">·</span>
      <span>{nodeCount} 个节点</span>
      {selectedCount > 0 ? (
        <>
          <span aria-hidden="true">·</span>
          <strong>已选择 {selectedCount} 个</strong>
        </>
      ) : null}
    </footer>
  )
}
