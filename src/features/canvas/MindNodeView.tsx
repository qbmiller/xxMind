import {
  Handle,
  NodeResizeControl,
  Position,
  type NodeProps,
} from "@xyflow/react"
import { createContext, useContext, useEffect, useRef, useState } from "react"
import { Minus, Plus } from "lucide-react"
import type { BranchDirection, ImagePosition } from "../../domain/document/types"
import { ImageNodeContent } from "../assets/ImageNodeContent"
import { NodeTextEditor } from "../editor/NodeTextEditor"

export interface MindNodeData extends Record<string, unknown> {
  label: string
  isRoot: boolean
  folded: boolean
  childCount: number
  direction: BranchDirection
  onToggleFold?: (nodeId: string) => void
  shape: "rounded-rectangle" | "rectangle" | "ellipse"
  image?: {
    src: string
    alt: string
    position: ImagePosition
    width: number
  }
  backgroundColor?: string
  borderColor?: string
  textAlign?: "left" | "center" | "right"
  wrapText?: boolean
  editRequestId?: number
  editingNodeId?: string
  onTextEdit?: (nodeId: string, value: string) => void
  onEditStart?: (nodeId: string) => void
  onCreateChild?: (nodeId: string) => void
  onWidthChange?: (nodeId: string, width: number) => void
  onAutoWidth?: (nodeId: string) => void
}

export const SingleSelectionContext = createContext(false)

const ports = [
  ["right", Position.Right, Position.Left],
  ["left", Position.Left, Position.Right],
  ["down", Position.Bottom, Position.Top],
  ["up", Position.Top, Position.Bottom],
] as const

export function MindNodeView({ id, data, selected }: NodeProps) {
  const singleSelection = useContext(SingleSelectionContext)
  const nodeData = data as MindNodeData
  const [editing, setEditing] = useState(false)
  const [hovered, setHovered] = useState(false)
  const consumedEditRequest = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (
      nodeData.editingNodeId !== undefined &&
      nodeData.editingNodeId !== id
    ) {
      setEditing(false)
      return
    }
    if (
      nodeData.editRequestId !== undefined &&
      consumedEditRequest.current !== nodeData.editRequestId
    ) {
      consumedEditRequest.current = nodeData.editRequestId
      setEditing(true)
    }
  }, [nodeData.editRequestId])
  const textContent = (
    <>
      {editing || (selected && singleSelection) ? (
        <NodeTextEditor
          value={nodeData.label}
          standby={!editing}
          onTyping={() => setEditing(true)}
          onCommit={(value) => {
            setEditing(false)
            nodeData.onTextEdit?.(id, value)
          }}
          onCreateChild={() => nodeData.onCreateChild?.(id)}
        />
      ) : null}
      {!editing && (
        <span className="mind-node__label">{nodeData.label || "未命名主题"}</span>
      )}
    </>
  )

  return (
    <div
      className={[
        "mind-node",
        nodeData.isRoot ? "mind-node--root" : "",
        `mind-node--${nodeData.shape}`,
        nodeData.wrapText === false ? "mind-node--no-wrap" : "",
        selected ? "mind-node--selected" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        backgroundColor: nodeData.backgroundColor,
        borderColor: nodeData.borderColor,
        textAlign: nodeData.textAlign,
      }}
      onClick={(event) => {
        event.currentTarget.querySelector<HTMLTextAreaElement>(
          "textarea[data-standby]",
        )?.focus({ preventScroll: true })
      }}
      onDoubleClick={(event) => {
        event.stopPropagation()
        nodeData.onEditStart?.(id)
        setEditing(true)
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {!editing && (hovered || selected) ? (
        <NodeResizeControl
          autoScale
          maxWidth={1200}
          minHeight={36}
          minWidth={96}
          position={Position.Right}
          resizeDirection="horizontal"
          onResizeEnd={(_, params) =>
            nodeData.onWidthChange?.(id, Math.round(params.width))
          }
        >
          <span
            aria-label="拖动调整宽度，双击自动适配"
            className="mind-node__resize-handle"
            role="button"
            title="拖动调整宽度，双击自动适配"
            onDoubleClick={(event) => {
              event.stopPropagation()
              nodeData.onAutoWidth?.(id)
            }}
          />
        </NodeResizeControl>
      ) : null}
      {ports.map(([id, , position]) => (
        <Handle key={id} id={id} className="mind-node__handle" type="target" position={position} />
      ))}
      {nodeData.image ? (
        <ImageNodeContent {...nodeData.image}>{textContent}</ImageNodeContent>
      ) : (
        textContent
      )}
      {!editing && (selected || hovered || nodeData.folded) ? (
        <div
          className={`mind-node__actions mind-node__actions--${nodeData.direction} nodrag nopan`}
          onMouseDown={(event) => event.preventDefault()}
          onDoubleClick={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          {nodeData.childCount > 0 && nodeData.onToggleFold ? (
            <button
              type="button"
              aria-expanded={!nodeData.folded}
              aria-label={nodeData.folded ? "展开分支" : "折叠分支"}
              title={nodeData.folded ? `展开 ${nodeData.childCount} 个子主题` : "折叠分支（空格）"}
              onClick={() => nodeData.onToggleFold?.(id)}
            >
              {nodeData.folded ? nodeData.childCount : <Minus size={13} />}
            </button>
          ) : null}
          {(selected || hovered) && nodeData.onCreateChild ? (
            <button
              type="button"
              aria-label="添加子主题"
              title="添加子主题（Tab）"
              onClick={() => nodeData.onCreateChild?.(id)}
            >
              <Plus size={14} />
            </button>
          ) : null}
        </div>
      ) : null}
      {ports.map(([id, position]) => (
        <Handle key={id} id={id} className="mind-node__handle" type="source" position={position} />
      ))}
    </div>
  )
}
