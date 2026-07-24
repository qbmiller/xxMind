import {
  ChevronDown,
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
} from "lucide-react"
import type { MindNode } from "../../domain/document/types"
import { NodeTextEditor } from "../editor/NodeTextEditor"

interface OutlineRowProps {
  node: MindNode
  depth: number
  selected: boolean
  editing: boolean
  childCount: number
  canMoveUp: boolean
  canMoveDown: boolean
  children?: React.ReactNode
  onSelect: () => void
  onEditStart: () => void
  onEditCommit: (value: string) => void
  onEditCancel: () => void
  onFoldToggle: () => void
  onMoveUp: () => void
  onMoveDown: () => void
}

export function OutlineRow({
  node,
  depth,
  selected,
  editing,
  childCount,
  canMoveUp,
  canMoveDown,
  children,
  onSelect,
  onEditStart,
  onEditCommit,
  onEditCancel,
  onFoldToggle,
  onMoveUp,
  onMoveDown,
}: OutlineRowProps) {
  return (
    <li
      className="outline-item"
      role="treeitem"
      aria-level={depth + 1}
      aria-label={node.text.plainText || "未命名主题"}
      aria-selected={selected}
      aria-expanded={childCount > 0 ? !node.folded : undefined}
      data-node-id={node.id}
      onDoubleClick={(event) => {
        event.stopPropagation()
        onEditStart()
      }}
    >
      <div
        className={["outline-row", selected ? "is-selected" : ""]
          .filter(Boolean)
          .join(" ")}
        style={{ "--outline-depth": depth } as React.CSSProperties}
        onClick={onSelect}
      >
        {childCount > 0 ? (
          <button
            className="outline-row__icon"
            type="button"
            aria-label={node.folded ? "展开" : "折叠"}
            onClick={(event) => {
              event.stopPropagation()
              onFoldToggle()
            }}
          >
            {node.folded ? (
              <ChevronRight size={15} aria-hidden="true" />
            ) : (
              <ChevronDown size={15} aria-hidden="true" />
            )}
          </button>
        ) : (
          <span className="outline-row__bullet" aria-hidden="true" />
        )}

        <div className="outline-row__content">
          {editing ? (
            <NodeTextEditor
              value={node.text.plainText}
              onCommit={onEditCommit}
              onCancel={onEditCancel}
            />
          ) : (
            <span>{node.text.plainText || "未命名主题"}</span>
          )}
        </div>

        <div className="outline-row__actions">
          <button
            className="outline-row__icon"
            type="button"
            title="上移"
            aria-label="上移"
            disabled={!canMoveUp}
            onClick={(event) => {
              event.stopPropagation()
              onMoveUp()
            }}
          >
            <ChevronsUp size={14} aria-hidden="true" />
          </button>
          <button
            className="outline-row__icon"
            type="button"
            title="下移"
            aria-label="下移"
            disabled={!canMoveDown}
            onClick={(event) => {
              event.stopPropagation()
              onMoveDown()
            }}
          >
            <ChevronsDown size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      {children}
    </li>
  )
}
