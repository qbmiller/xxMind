import { CheckCircle2, Tag } from "lucide-react"
import type { MindDocument } from "../../domain/document/types"

interface TagsTasksPanelProps {
  document: MindDocument
  selectedNodeIds: string[]
}

export function TagsTasksPanel({
  document,
  selectedNodeIds,
}: TagsTasksPanelProps) {
  const selectedNode =
    selectedNodeIds.length === 1 ? document.nodes[selectedNodeIds[0]] : undefined

  return (
    <section className="inspector-panel" aria-label="标签和任务设置">
      <div className="inspector-panel__row">
        <Tag size={16} aria-hidden="true" />
        <span>{selectedNode?.tags.length ? selectedNode.tags.join("、") : "无标签"}</span>
      </div>
      <div className="inspector-panel__row">
        <CheckCircle2 size={16} aria-hidden="true" />
        <span>
          {selectedNode?.task
            ? selectedNode.task.completed
              ? "任务已完成"
              : "任务未完成"
            : "未设为任务"}
        </span>
      </div>
    </section>
  )
}
