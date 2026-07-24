import { replaceDocumentSearchText } from "../../domain/document/textReplacement"
import type { MindDocument, MindNode } from "../../domain/document/types"

export type SearchField =
  | "title"
  | "link"
  | "note"
  | "summary"
  | "tag"
  | "task"
  | "filter"

export type SearchTaskState = "any" | "none" | "incomplete" | "completed"

export interface SearchQuery {
  query: string
  tag?: string
  taskState?: SearchTaskState
}

export interface SearchMatch {
  nodeId: string
  field: SearchField
  text: string
}

interface IndexedField {
  field: Exclude<SearchField, "filter">
  text: string
  normalizedText: string
}

interface IndexedNode {
  nodeId: string
  tags: string[]
  taskState: Exclude<SearchTaskState, "any">
  fields: IndexedField[]
  fingerprint: string
}

export interface SearchIndexUpdate {
  updatedNodeIds: string[]
  removedNodeIds: string[]
}

export class DocumentSearchIndex {
  private entries = new Map<string, IndexedNode>()

  constructor(document: MindDocument) {
    this.update(document)
  }

  update(document: MindDocument): SearchIndexUpdate {
    const summaryNodeIds = new Set(
      document.summaries.map((summary) => summary.summaryNodeId),
    )
    const updatedNodeIds: string[] = []
    const removedNodeIds: string[] = []

    for (const nodeId of this.entries.keys()) {
      if (!document.nodes[nodeId]) {
        this.entries.delete(nodeId)
        removedNodeIds.push(nodeId)
      }
    }

    for (const node of Object.values(document.nodes)) {
      const next = createIndexedNode(node, summaryNodeIds.has(node.id))
      if (this.entries.get(node.id)?.fingerprint !== next.fingerprint) {
        this.entries.set(node.id, next)
        updatedNodeIds.push(node.id)
      }
    }

    return { updatedNodeIds, removedNodeIds }
  }

  search({ query, tag, taskState = "any" }: SearchQuery): SearchMatch[] {
    const normalizedQuery = normalize(query)
    const normalizedTag = normalize(tag ?? "")
    const matches: SearchMatch[] = []

    for (const entry of this.entries.values()) {
      if (
        normalizedTag &&
        !entry.tags.some((candidate) => normalize(candidate) === normalizedTag)
      ) {
        continue
      }
      if (taskState !== "any" && entry.taskState !== taskState) {
        continue
      }

      if (!normalizedQuery) {
        if (normalizedTag || taskState !== "any") {
          matches.push({
            nodeId: entry.nodeId,
            field: "filter",
            text: filterDescription(entry),
          })
        }
        continue
      }

      for (const field of entry.fields) {
        if (field.normalizedText.includes(normalizedQuery)) {
          matches.push({
            nodeId: entry.nodeId,
            field: field.field,
            text: field.text,
          })
        }
      }
    }

    return matches
  }

  availableTags(): string[] {
    const tags = new Map<string, string>()
    for (const entry of this.entries.values()) {
      for (const tag of entry.tags) {
        const key = normalize(tag)
        if (!tags.has(key)) {
          tags.set(key, tag)
        }
      }
    }
    return [...tags.values()].sort((left, right) =>
      left.localeCompare(right, "zh-CN"),
    )
  }
}

export function replaceSearchText(
  document: MindDocument,
  query: string,
  replacement: string,
  nodeIds?: Iterable<string>,
): MindDocument {
  return replaceDocumentSearchText(
    document,
    query,
    replacement,
    nodeIds,
  )
}

export function expandAncestorsForResult(
  document: MindDocument,
  nodeId: string,
): MindDocument {
  if (!document.nodes[nodeId]) {
    return document
  }

  const next = structuredClone(document)
  let parentId = next.nodes[nodeId].parentId
  while (parentId) {
    const parent = next.nodes[parentId]
    if (!parent) {
      break
    }
    parent.folded = false
    parentId = parent.parentId
  }
  return next
}

export function ancestorIdsForResult(
  document: MindDocument,
  nodeId: string,
): string[] {
  const ancestors: string[] = []
  let parentId = document.nodes[nodeId]?.parentId ?? null
  while (parentId) {
    const parent = document.nodes[parentId]
    if (!parent) {
      break
    }
    ancestors.push(parent.id)
    parentId = parent.parentId
  }
  return ancestors
}

function createIndexedNode(node: MindNode, isSummary: boolean): IndexedNode {
  const taskState = node.task
    ? node.task.completed
      ? "completed"
      : "incomplete"
    : "none"
  const fields: IndexedField[] = [
    createIndexedField(isSummary ? "summary" : "title", node.text.plainText),
    ...node.text.marks.flatMap((mark) =>
      mark.href ? [createIndexedField("link", mark.href)] : [],
    ),
    createIndexedField("note", node.notesMarkdown),
    ...node.tags.map((tag) => createIndexedField("tag", tag)),
    ...(taskState === "completed"
      ? [createIndexedField("task", "任务 已完成 completed done")]
      : taskState === "incomplete"
        ? [createIndexedField("task", "任务 未完成 incomplete todo")]
        : []),
  ].filter((field) => field.text.length > 0)
  const fingerprint = JSON.stringify({
    text: node.text,
    notesMarkdown: node.notesMarkdown,
    tags: node.tags,
    task: node.task,
    isSummary,
  })

  return {
    nodeId: node.id,
    tags: [...node.tags],
    taskState,
    fields,
    fingerprint,
  }
}

function createIndexedField(
  field: Exclude<SearchField, "filter">,
  text: string,
): IndexedField {
  return { field, text, normalizedText: normalize(text) }
}

function filterDescription(entry: IndexedNode): string {
  return [
    ...entry.tags,
    entry.taskState === "completed"
      ? "已完成"
      : entry.taskState === "incomplete"
        ? "未完成"
        : "非任务",
  ].join(" · ")
}

function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase("zh-CN")
}
