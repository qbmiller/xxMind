import { createMindNode } from "../../domain/document/factory"
import type {
  Association,
  MindDocument,
  MindNode,
  SummaryRelation,
} from "../../domain/document/types"

export const XXMIND_CLIPBOARD_MIME = "application/x-xxmind-nodes+json"

export interface ClipboardBundle {
  structured: string
  markdown: string
  plainText: string
}

export interface ClipboardContent {
  structured?: string
  markdown?: string
  plainText?: string
}

interface StructuredClipboardPayload {
  version: 1
  roots: string[]
  nodes: Record<string, MindNode>
  associations: Association[]
  summaries: SummaryRelation[]
}

export interface PastedStructuredContent {
  nodes: MindNode[]
  associations: Association[]
  summaries: SummaryRelation[]
}

export function createClipboardBundle(
  document: MindDocument,
  selectedNodeIds: string[],
): ClipboardBundle {
  const roots = topLevelSelection(document, selectedNodeIds)
  const includedIds = collectSubtrees(document, roots)
  const nodes = Object.fromEntries(
    [...includedIds].map((nodeId) => [
      nodeId,
      structuredClone(document.nodes[nodeId]),
    ]),
  )
  const associations = document.associations.filter(
    (association) =>
      includedIds.has(association.sourceNodeId) &&
      includedIds.has(association.targetNodeId),
  )
  const summaries = document.summaries.filter(
    (summary) =>
      includedIds.has(summary.summaryNodeId) &&
      summary.memberNodeIds.every((nodeId) => includedIds.has(nodeId)),
  )

  return {
    structured: JSON.stringify({
      version: 1,
      roots,
      nodes,
      associations,
      summaries,
    } satisfies StructuredClipboardPayload),
    markdown: renderOutline(document, roots, true),
    plainText: renderOutline(document, roots, false),
  }
}

export function parseIndentedText(
  text: string,
  targetParentId: string,
  createId: () => string = () => crypto.randomUUID(),
): MindNode[] {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(parseOutlineLine)
    .filter((line): line is ParsedLine => line !== null)

  const nodes: MindNode[] = []
  const ancestors: Array<{ indent: number; nodeId: string }> = [
    { indent: -1, nodeId: targetParentId },
  ]
  const nextOrder = new Map<string, number>()

  for (const line of lines) {
    while (
      ancestors.length > 1 &&
      ancestors[ancestors.length - 1].indent >= line.indent
    ) {
      ancestors.pop()
    }
    const parentId = ancestors[ancestors.length - 1].nodeId
    const order = nextOrder.get(parentId) ?? 0
    nextOrder.set(parentId, order + 1)
    const node = createMindNode({
      id: createId(),
      parentId,
      order,
      text: line.text,
    })
    nodes.push(node)
    ancestors.push({ indent: line.indent, nodeId: node.id })
  }

  return nodes
}

export function parseStructuredClipboard(
  structured: string,
  targetParentId: string,
  createId: () => string = () => crypto.randomUUID(),
): PastedStructuredContent {
  const payload = parseStructuredPayload(structured)
  const idMap = new Map<string, string>()
  for (const sourceId of Object.keys(payload.nodes)) {
    idMap.set(sourceId, createId())
  }
  const rootOrders = new Map(
    payload.roots.map((rootId, order) => [rootId, order]),
  )
  const nodes = Object.values(payload.nodes)
    .map((sourceNode) => {
      const mappedId = idMap.get(sourceNode.id)
      if (!mappedId) {
        throw new Error(`Missing pasted node mapping for ${sourceNode.id}`)
      }
      const isRoot = rootOrders.has(sourceNode.id)
      const mappedParentId = isRoot
        ? targetParentId
        : sourceNode.parentId
          ? idMap.get(sourceNode.parentId)
          : undefined
      if (!mappedParentId) {
        throw new Error(`Missing pasted parent for ${sourceNode.id}`)
      }
      return {
        ...structuredClone(sourceNode),
        id: mappedId,
        parentId: mappedParentId,
        order: isRoot ? (rootOrders.get(sourceNode.id) ?? 0) : sourceNode.order,
      }
    })
    .sort((left, right) => hierarchyOrder(left, right, targetParentId))

  const associations = payload.associations.map((association) => ({
    ...structuredClone(association),
    id: createId(),
    sourceNodeId: requireMappedId(idMap, association.sourceNodeId),
    targetNodeId: requireMappedId(idMap, association.targetNodeId),
  }))
  const summaries = payload.summaries.map((summary) => ({
    ...structuredClone(summary),
    id: createId(),
    summaryNodeId: requireMappedId(idMap, summary.summaryNodeId),
    memberNodeIds: summary.memberNodeIds.map((nodeId) =>
      requireMappedId(idMap, nodeId),
    ),
  }))

  return { nodes, associations, summaries }
}

export function parseClipboardContent(
  content: ClipboardContent,
  targetParentId: string,
  createId: () => string = () => crypto.randomUUID(),
): PastedStructuredContent {
  if (content.structured) {
    try {
      return parseStructuredClipboard(
        content.structured,
        targetParentId,
        createId,
      )
    } catch {
      // Fall through to portable text formats for malformed external data.
    }
  }
  const text = content.markdown || content.plainText || ""
  return {
    nodes: parseIndentedText(text, targetParentId, createId),
    associations: [],
    summaries: [],
  }
}

export async function writeClipboardBundle(
  bundle: ClipboardBundle,
): Promise<void> {
  if (navigator.clipboard.write && typeof ClipboardItem !== "undefined") {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          [XXMIND_CLIPBOARD_MIME]: new Blob([bundle.structured], {
            type: XXMIND_CLIPBOARD_MIME,
          }),
          "text/markdown": new Blob([bundle.markdown], {
            type: "text/markdown",
          }),
          "text/plain": new Blob([bundle.plainText], {
            type: "text/plain",
          }),
        }),
      ])
      return
    } catch {
      // Fall back when a WebView rejects custom clipboard MIME types.
    }
  }
  await navigator.clipboard.writeText(bundle.markdown || bundle.plainText)
}

export async function readClipboardContent(): Promise<ClipboardContent> {
  if (navigator.clipboard.read) {
    try {
      const items = await navigator.clipboard.read()
      const content: ClipboardContent = {}
      for (const item of items) {
        if (!content.structured && item.types.includes(XXMIND_CLIPBOARD_MIME)) {
          content.structured = await readClipboardItem(
            item,
            XXMIND_CLIPBOARD_MIME,
          )
        }
        if (!content.markdown && item.types.includes("text/markdown")) {
          content.markdown = await readClipboardItem(item, "text/markdown")
        }
        if (!content.plainText && item.types.includes("text/plain")) {
          content.plainText = await readClipboardItem(item, "text/plain")
        }
      }
      if (content.structured || content.markdown || content.plainText) {
        return content
      }
    } catch {
      // Some WebViews expose read() but only permit readText().
    }
  }
  return { plainText: await navigator.clipboard.readText() }
}

function topLevelSelection(
  document: MindDocument,
  selectedNodeIds: string[],
): string[] {
  const selected = new Set(
    selectedNodeIds.filter((nodeId) => document.nodes[nodeId] !== undefined),
  )
  return [...selected]
    .filter((nodeId) => {
      let parentId = document.nodes[nodeId].parentId
      while (parentId) {
        if (selected.has(parentId)) {
          return false
        }
        parentId = document.nodes[parentId]?.parentId ?? null
      }
      return true
    })
    .sort((leftId, rightId) => {
      const left = document.nodes[leftId]
      const right = document.nodes[rightId]
      return left.order - right.order || left.id.localeCompare(right.id)
    })
}

function collectSubtrees(document: MindDocument, roots: string[]): Set<string> {
  const included = new Set<string>()
  const stack = [...roots]
  while (stack.length > 0) {
    const nodeId = stack.pop()
    if (!nodeId || included.has(nodeId)) {
      continue
    }
    included.add(nodeId)
    for (const child of orderedChildren(document, nodeId)) {
      stack.push(child.id)
    }
  }
  return included
}

function renderOutline(
  document: MindDocument,
  roots: string[],
  markdown: boolean,
): string {
  const lines: string[] = []
  const visit = (nodeId: string, depth: number) => {
    const node = document.nodes[nodeId]
    const prefix = markdown ? `${"  ".repeat(depth)}- ` : "  ".repeat(depth)
    lines.push(`${prefix}${node.text.plainText}`)
    for (const child of orderedChildren(document, nodeId)) {
      visit(child.id, depth + 1)
    }
  }
  for (const rootId of roots) {
    visit(rootId, 0)
  }
  return lines.join("\n")
}

function orderedChildren(document: MindDocument, parentId: string): MindNode[] {
  return Object.values(document.nodes)
    .filter((node) => node.parentId === parentId)
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
}

interface ParsedLine {
  indent: number
  text: string
}

function parseOutlineLine(line: string): ParsedLine | null {
  if (line.trim().length === 0) {
    return null
  }
  const whitespace = line.match(/^[\t ]*/)?.[0] ?? ""
  const indent = [...whitespace].reduce(
    (width, character) => width + (character === "\t" ? 2 : 1),
    0,
  )
  const value = line
    .slice(whitespace.length)
    .replace(/^(?:[-+*]\s+|\d+[.)]\s+)/, "")
    .trim()
  return value.length > 0 ? { indent, text: value } : null
}

function parseStructuredPayload(structured: string): StructuredClipboardPayload {
  const value: unknown = JSON.parse(structured)
  if (
    !value ||
    typeof value !== "object" ||
    !("version" in value) ||
    value.version !== 1 ||
    !("roots" in value) ||
    !Array.isArray(value.roots) ||
    !value.roots.every((rootId) => typeof rootId === "string") ||
    !("nodes" in value) ||
    !value.nodes ||
    typeof value.nodes !== "object" ||
    !("associations" in value) ||
    !Array.isArray(value.associations) ||
    !("summaries" in value) ||
    !Array.isArray(value.summaries)
  ) {
    throw new Error("Unsupported xxMind clipboard payload")
  }
  return value as StructuredClipboardPayload
}

function requireMappedId(idMap: Map<string, string>, sourceId: string): string {
  const mappedId = idMap.get(sourceId)
  if (!mappedId) {
    throw new Error(`Missing pasted node mapping for ${sourceId}`)
  }
  return mappedId
}

function hierarchyOrder(
  left: MindNode,
  right: MindNode,
  targetParentId: string,
): number {
  if (left.parentId === targetParentId && right.parentId !== targetParentId) {
    return -1
  }
  if (right.parentId === targetParentId && left.parentId !== targetParentId) {
    return 1
  }
  return left.order - right.order
}

async function readClipboardItem(
  item: ClipboardItem,
  mimeType: string,
): Promise<string> {
  return (await item.getType(mimeType)).text()
}
