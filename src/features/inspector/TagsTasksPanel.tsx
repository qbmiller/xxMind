import type { MindDocument } from "../../domain/document/types"
import { TagEditor } from "../metadata/TagEditor"
import { TaskToggle } from "../metadata/TaskToggle"

interface TagsTasksPanelProps {
  document: MindDocument
  selectedNodeIds: string[]
  onTagsChange: (tagsByNodeId: Record<string, string[]>) => void
  onTaskChange: (
    nodeIds: string[],
    task: { completed: boolean } | null,
  ) => void
}

export function TagsTasksPanel({
  document,
  selectedNodeIds,
  onTagsChange,
  onTaskChange,
}: TagsTasksPanelProps) {
  const selectedNodes = selectedNodeIds
    .map((nodeId) => document.nodes[nodeId])
    .filter((node) => node !== undefined)
  const tags = uniqueTags(selectedNodes.flatMap((node) => node.tags))
  const selectedTask = selectedNodes[0]?.task ?? null

  return (
    <section className="inspector-panel" aria-label="标签和任务设置">
      <span className="field-label">
        标签 · {selectedNodes.length} 个节点
      </span>
      <TagEditor
        tags={tags}
        disabled={selectedNodes.length === 0}
        onChange={(nextTags) => {
          const removed = tags.filter((tag) => !nextTags.includes(tag))
          const added = nextTags.filter((tag) => !tags.includes(tag))
          onTagsChange(
            Object.fromEntries(
              selectedNodes.map((node) => [
                node.id,
                uniqueTags([
                  ...node.tags.filter((tag) => !removed.includes(tag)),
                  ...added,
                ]),
              ]),
            ),
          )
        }}
      />
      <span className="field-label metadata-task-label">任务状态</span>
      <TaskToggle
        task={selectedTask}
        disabled={selectedNodes.length === 0}
        onChange={(task) =>
          onTaskChange(
            selectedNodes.map((node) => node.id),
            task,
          )
        }
      />
    </section>
  )
}

function uniqueTags(tags: string[]): string[] {
  return [...new Set(tags)]
}
