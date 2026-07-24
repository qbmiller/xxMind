import { Handle, Position, type NodeProps } from "@xyflow/react"
import { useState } from "react"
import type { ImagePosition } from "../../domain/document/types"
import { ImageNodeContent } from "../assets/ImageNodeContent"
import { NodeTextEditor } from "../editor/NodeTextEditor"

export interface MindNodeData extends Record<string, unknown> {
  label: string
  isRoot: boolean
  folded: boolean
  childCount: number
  shape: "text" | "underline" | "rounded-rectangle" | "rectangle" | "ellipse"
  image?: {
    src: string
    alt: string
    position: ImagePosition
    width: number
  }
  onTextEdit?: (nodeId: string, value: string) => void
}

export function MindNodeView({ id, data, selected }: NodeProps) {
  const nodeData = data as MindNodeData
  const [editing, setEditing] = useState(false)
  const textContent = editing ? (
    <NodeTextEditor
      value={nodeData.label}
      onCommit={(value) => {
        setEditing(false)
        nodeData.onTextEdit?.(id, value)
      }}
      onCancel={() => setEditing(false)}
    />
  ) : (
    <span className="mind-node__label">{nodeData.label || "未命名主题"}</span>
  )

  return (
    <div
      className={[
        "mind-node",
        nodeData.isRoot ? "mind-node--root" : "",
        `mind-node--${nodeData.shape}`,
        selected ? "mind-node--selected" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onDoubleClick={(event) => {
        event.stopPropagation()
        setEditing(true)
      }}
    >
      <Handle className="mind-node__handle" type="target" position={Position.Left} />
      {nodeData.image ? (
        <ImageNodeContent {...nodeData.image}>{textContent}</ImageNodeContent>
      ) : (
        textContent
      )}
      {nodeData.childCount > 0 ? (
        <span className="mind-node__fold" aria-label={nodeData.folded ? "已折叠" : "已展开"}>
          {nodeData.folded ? nodeData.childCount : "−"}
        </span>
      ) : null}
      <Handle className="mind-node__handle" type="source" position={Position.Right} />
    </div>
  )
}
