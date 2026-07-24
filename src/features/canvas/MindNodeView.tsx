import { Handle, Position, type NodeProps } from "@xyflow/react"

export interface MindNodeData extends Record<string, unknown> {
  label: string
  isRoot: boolean
  folded: boolean
  childCount: number
  shape: "text" | "underline" | "rounded-rectangle" | "rectangle" | "ellipse"
}

export function MindNodeView({ data, selected }: NodeProps) {
  const nodeData = data as MindNodeData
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
    >
      <Handle className="mind-node__handle" type="target" position={Position.Left} />
      <span className="mind-node__label">{nodeData.label || "未命名主题"}</span>
      {nodeData.childCount > 0 ? (
        <span className="mind-node__fold" aria-label={nodeData.folded ? "已折叠" : "已展开"}>
          {nodeData.folded ? nodeData.childCount : "−"}
        </span>
      ) : null}
      <Handle className="mind-node__handle" type="source" position={Position.Right} />
    </div>
  )
}
