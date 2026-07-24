import {
  ChevronDown,
  PanelRight,
  Redo2,
  Share2,
  Undo2,
} from "lucide-react"

interface ToolbarProps {
  documentTitle: string
  isDirty: boolean
  inspectorOpen: boolean
  viewMenuOpen: boolean
  canUndo?: boolean
  canRedo?: boolean
  onInspectorToggle: () => void
  onViewMenuToggle: () => void
  onUndo?: () => void
  onRedo?: () => void
}

export function Toolbar({
  documentTitle,
  isDirty,
  inspectorOpen,
  viewMenuOpen,
  canUndo = false,
  canRedo = false,
  onInspectorToggle,
  onViewMenuToggle,
  onUndo,
  onRedo,
}: ToolbarProps) {
  const inspectorLabel = inspectorOpen ? "隐藏检查器" : "显示检查器"

  return (
    <header className="toolbar">
      <div className="toolbar__leading">
        <button
          className={["icon-button", "view-button", viewMenuOpen ? "is-active" : ""]
            .filter(Boolean)
            .join(" ")}
          type="button"
          title="切换视图"
          aria-label="切换视图"
          aria-expanded={viewMenuOpen}
          onClick={onViewMenuToggle}
        >
          <span className="view-mark" aria-hidden="true" />
          <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <span className="toolbar__divider" aria-hidden="true" />
        <button
          className="icon-button"
          type="button"
          title="撤销"
          aria-label="撤销"
          disabled={!canUndo}
          onClick={onUndo}
        >
          <Undo2 size={17} strokeWidth={1.65} aria-hidden="true" />
        </button>
        <button
          className="icon-button"
          type="button"
          title="重做"
          aria-label="重做"
          disabled={!canRedo}
          onClick={onRedo}
        >
          <Redo2 size={17} strokeWidth={1.65} aria-hidden="true" />
        </button>
      </div>

      <div className="document-title">
        <strong>{documentTitle}</strong>
        <span>{isDirty ? "已修改" : "已保存"}</span>
      </div>

      <div className="toolbar-actions">
        <button className="icon-button" type="button" title="导出" aria-label="导出">
          <Share2 size={18} strokeWidth={1.65} aria-hidden="true" />
        </button>
        <button
          className={["icon-button", inspectorOpen ? "is-active" : ""]
            .filter(Boolean)
            .join(" ")}
          type="button"
          title={inspectorLabel}
          aria-label={inspectorLabel}
          aria-pressed={inspectorOpen}
          onClick={onInspectorToggle}
        >
          <PanelRight size={18} strokeWidth={1.65} aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}
