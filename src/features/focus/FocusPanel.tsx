import { useState } from "react"
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Focus,
  Layers3,
  X,
} from "lucide-react"
import "../search/search.css"
import "./focus.css"

interface FocusPanelProps {
  selectedNodeLabel?: string
  currentFolded: boolean
  focusActive: boolean
  onToggleCurrent: () => void
  onSetSubtree: (folded: boolean) => void
  onSetDepth: (depth: number) => void
  onToggleBranchFocus: () => void
  onClose: () => void
}

export function FocusPanel({
  selectedNodeLabel,
  currentFolded,
  focusActive,
  onToggleCurrent,
  onSetSubtree,
  onSetDepth,
  onToggleBranchFocus,
  onClose,
}: FocusPanelProps) {
  const [depth, setDepth] = useState(2)
  const disabled = !selectedNodeLabel

  return (
    <section
      className="focus-panel"
      role="dialog"
      aria-label="折叠与聚焦"
    >
      <header className="floating-panel__header">
        <div>
          <strong>折叠与聚焦</strong>
          <span>{selectedNodeLabel ?? "未选择节点"}</span>
        </div>
        <button
          className="panel-icon-button"
          type="button"
          title="关闭聚焦控制"
          aria-label="关闭聚焦控制"
          onClick={onClose}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </header>

      <div className="focus-panel__body">
        <button
          type="button"
          disabled={disabled}
          aria-label={currentFolded ? "展开当前节点" : "折叠当前节点"}
          onClick={onToggleCurrent}
        >
          {currentFolded ? (
            <ChevronsUpDown size={16} aria-hidden="true" />
          ) : (
            <ChevronsDownUp size={16} aria-hidden="true" />
          )}
          <span>
            <strong>当前节点</strong>
            <small>{currentFolded ? "展开子节点" : "折叠子节点"}</small>
          </span>
        </button>

        <div className="focus-panel__pair">
          <button
            type="button"
            disabled={disabled}
            aria-label="折叠整棵子树"
            onClick={() => onSetSubtree(true)}
          >
            折叠子树
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-label="展开整棵子树"
            onClick={() => onSetSubtree(false)}
          >
            展开子树
          </button>
        </div>

        <div className="focus-depth">
          <Layers3 size={16} aria-hidden="true" />
          <label>
            <span>展开到层级</span>
            <input
              type="number"
              min={0}
              max={99}
              aria-label="展开层级"
              value={depth}
              disabled={disabled}
              onChange={(event) =>
                setDepth(
                  Math.max(
                    0,
                    Math.min(99, Number(event.currentTarget.value)),
                  ),
                )
              }
            />
          </label>
          <button
            type="button"
            aria-label="应用展开层级"
            disabled={disabled}
            onClick={() => onSetDepth(depth)}
          >
            应用
          </button>
        </div>

        <button
          className={focusActive ? "is-active" : ""}
          type="button"
          disabled={disabled && !focusActive}
          aria-label={focusActive ? "退出分支聚焦" : "聚焦此分支"}
          onClick={onToggleBranchFocus}
        >
          <Focus size={16} aria-hidden="true" />
          <span>
            <strong>{focusActive ? "退出分支聚焦" : "聚焦此分支"}</strong>
            <small>
              {focusActive ? "恢复进入前的折叠状态" : "仅显示当前分支"}
            </small>
          </span>
        </button>
      </div>
    </section>
  )
}
