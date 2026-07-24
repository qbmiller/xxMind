import {
  Check,
  ListTree,
  Network,
  Search,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import type { DocumentViewState } from "../../domain/document/types"

interface ViewMenuProps {
  mode: DocumentViewState["mode"]
  onModeChange: (mode: DocumentViewState["mode"]) => void
}

export function ViewMenu({ mode, onModeChange }: ViewMenuProps) {
  return (
    <div className="view-menu" role="menu" aria-label="视图菜单">
      <p className="view-menu__label">视图</p>
      <button
        className="view-menu__item"
        type="button"
        role="menuitemradio"
        aria-checked={mode === "mindmap"}
        onClick={() => onModeChange("mindmap")}
      >
        <Network size={16} aria-hidden="true" />
        <span>思维导图</span>
        {mode === "mindmap" ? <Check size={15} aria-hidden="true" /> : <i />}
      </button>
      <button
        className="view-menu__item"
        type="button"
        role="menuitemradio"
        aria-checked={mode === "outline"}
        onClick={() => onModeChange("outline")}
      >
        <ListTree size={16} aria-hidden="true" />
        <span>大纲</span>
        {mode === "outline" ? <Check size={15} aria-hidden="true" /> : <i />}
      </button>
      <span className="view-menu__separator" aria-hidden="true" />
      <button className="view-menu__item" type="button" role="menuitem">
        <ZoomIn size={16} aria-hidden="true" />
        <span>放大</span>
        <kbd>⌘+</kbd>
      </button>
      <button className="view-menu__item" type="button" role="menuitem">
        <ZoomOut size={16} aria-hidden="true" />
        <span>缩小</span>
        <kbd>⌘−</kbd>
      </button>
      <button className="view-menu__item" type="button" role="menuitem">
        <Search size={16} aria-hidden="true" />
        <span>查找</span>
        <kbd>⌘F</kbd>
      </button>
    </div>
  )
}
