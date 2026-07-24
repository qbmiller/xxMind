import {
  ChevronDown,
  FileInput,
  ImagePlus,
  Link2,
  PanelRight,
  Redo2,
  ScanSearch,
  Search,
  Share2,
  TextQuote,
  Undo2,
} from "lucide-react"

interface ToolbarProps {
  documentTitle: string
  isDirty: boolean
  inspectorOpen: boolean
  viewMenuOpen: boolean
  canUndo?: boolean
  canRedo?: boolean
  canCreateAssociation?: boolean
  canCreateSummary?: boolean
  canAttachImage?: boolean
  searchOpen?: boolean
  focusOpen?: boolean
  onInspectorToggle: () => void
  onViewMenuToggle: () => void
  onUndo?: () => void
  onRedo?: () => void
  onAssociation?: () => void
  onSummary?: () => void
  onImage?: () => void
  onSearch?: () => void
  onFocus?: () => void
  onImport?: () => void
  onExport?: () => void
}

export function Toolbar({
  documentTitle,
  isDirty,
  inspectorOpen,
  viewMenuOpen,
  canUndo = false,
  canRedo = false,
  canCreateAssociation = false,
  canCreateSummary = false,
  canAttachImage = false,
  searchOpen = false,
  focusOpen = false,
  onInspectorToggle,
  onViewMenuToggle,
  onUndo,
  onRedo,
  onAssociation,
  onSummary,
  onImage,
  onSearch,
  onFocus,
  onImport,
  onExport,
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
          className="icon-button toolbar-action--compact-hidden"
          type="button"
          title="撤销"
          aria-label="撤销"
          disabled={!canUndo}
          onClick={onUndo}
        >
          <Undo2 size={17} strokeWidth={1.65} aria-hidden="true" />
        </button>
        <button
          className="icon-button toolbar-action--compact-hidden"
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
        <button
          className={["icon-button", searchOpen ? "is-active" : ""]
            .filter(Boolean)
            .join(" ")}
          type="button"
          title="查找与替换"
          aria-label="查找与替换"
          aria-pressed={searchOpen}
          onClick={onSearch}
        >
          <Search size={17} strokeWidth={1.65} aria-hidden="true" />
        </button>
        <button
          className={["icon-button", focusOpen ? "is-active" : ""]
            .filter(Boolean)
            .join(" ")}
          type="button"
          title="折叠与聚焦"
          aria-label="折叠与聚焦"
          aria-pressed={focusOpen}
          onClick={onFocus}
        >
          <ScanSearch size={17} strokeWidth={1.65} aria-hidden="true" />
        </button>
        <span className="toolbar__divider" aria-hidden="true" />
        <button
          className="icon-button toolbar-action--compact-hidden"
          type="button"
          title="创建关联"
          aria-label="创建关联"
          disabled={!canCreateAssociation}
          onClick={onAssociation}
        >
          <Link2 size={17} strokeWidth={1.65} aria-hidden="true" />
        </button>
        <button
          className="icon-button toolbar-action--compact-hidden"
          type="button"
          title="创建总结"
          aria-label="创建总结"
          disabled={!canCreateSummary}
          onClick={onSummary}
        >
          <TextQuote size={17} strokeWidth={1.65} aria-hidden="true" />
        </button>
        <button
          className="icon-button toolbar-action--compact-hidden"
          type="button"
          title="添加图片"
          aria-label="添加图片"
          disabled={!canAttachImage}
          onClick={onImage}
        >
          <ImagePlus size={17} strokeWidth={1.65} aria-hidden="true" />
        </button>
        <span className="toolbar__divider" aria-hidden="true" />
        <button
          className="icon-button"
          type="button"
          title="导入文档"
          aria-label="导入文档"
          onClick={onImport}
        >
          <FileInput size={18} strokeWidth={1.65} aria-hidden="true" />
        </button>
        <button
          className="icon-button toolbar-action--compact-hidden"
          type="button"
          title="导出"
          aria-label="导出"
          onClick={onExport}
        >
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
