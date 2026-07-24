import type { MindNode } from "../document/types"
import type { DocumentCommand } from "./command"

export function setNodeNotes(
  nodeId: string,
  notesMarkdown: string,
): DocumentCommand {
  return {
    type: "node/set-notes",
    nodeId,
    notesMarkdown,
  }
}

export function setNodeTags(
  nodeIds: string[],
  tags: string[],
): DocumentCommand {
  return {
    type: "node/set-tags",
    nodeIds,
    tags: normalizeTags(tags),
  }
}

export function setNodeTagsByNode(
  tagsByNodeId: Record<string, string[]>,
): DocumentCommand {
  return {
    type: "node/set-tags-many",
    tagsByNodeId: Object.fromEntries(
      Object.entries(tagsByNodeId).map(([nodeId, tags]) => [
        nodeId,
        normalizeTags(tags),
      ]),
    ),
  }
}

export function setNodeTasks(
  nodeIds: string[],
  task: MindNode["task"],
): DocumentCommand {
  return {
    type: "node/set-task",
    nodeIds,
    task,
  }
}

export function replaceDocumentText(
  query: string,
  replacement: string,
  nodeIds?: string[],
): DocumentCommand {
  return {
    type: "document/replace-text",
    query,
    replacement,
    nodeIds,
  }
}

function normalizeTags(tags: string[]): string[] {
  const unique = new Map<string, string>()
  for (const input of tags) {
    const tag = input.trim()
    const key = tag.normalize("NFKC").toLocaleLowerCase("zh-CN")
    if (tag && !unique.has(key)) {
      unique.set(key, tag)
    }
  }
  return [...unique.values()]
}
