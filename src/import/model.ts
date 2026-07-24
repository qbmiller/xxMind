import {
  createMindDocument,
  createMindNode,
} from "../domain/document/factory"
import type {
  MindDocument,
  MindNode,
  NodeStyle,
  NodeText,
} from "../domain/document/types"
import { ImportFailure, type ImportWarning } from "./types"

export const MAX_IMPORT_DEPTH = 256

interface AddImportedNode {
  parentId: string | null
  text: NodeText
  notesMarkdown?: string
  folded?: boolean
  style?: NodeStyle
}

export class ImportedDocumentBuilder {
  readonly warnings: ImportWarning[] = []
  private readonly value: MindDocument

  constructor(title: string) {
    this.value = createMindDocument({
      documentId: newId(),
      rootId: newId(),
      title: title.trim() || "未命名导图",
    })
    this.value.nodes = {}
    this.value.roots = []
  }

  addNode({
    parentId,
    text,
    notesMarkdown = "",
    folded = false,
    style = {},
  }: AddImportedNode): MindNode {
    if (parentId !== null && !this.value.nodes[parentId]) {
      throw new ImportFailure(
        "malformed-input",
        "导入内容包含缺失的父节点。",
      )
    }
    const order =
      parentId === null
        ? this.value.roots.length
        : Object.values(this.value.nodes).filter(
            (node) => node.parentId === parentId,
          ).length
    const node = createMindNode({
      id: newId(),
      parentId,
      order,
      text: text.plainText || "未命名主题",
    })
    node.text = text.plainText
      ? structuredClone(text)
      : { plainText: "未命名主题", marks: [] }
    node.notesMarkdown = notesMarkdown.trim()
    node.folded = folded
    node.style = structuredClone(style)
    this.value.nodes[node.id] = node

    if (parentId === null) {
      this.value.roots.push({
        nodeId: node.id,
        position: {
          x: (this.value.roots.length % 3) * 420,
          y: Math.floor(this.value.roots.length / 3) * 280,
        },
        layout: "balanced",
      })
    }
    return node
  }

  appendNodeNote(nodeId: string, note: string): void {
    const node = this.value.nodes[nodeId]
    if (!node) {
      throw new ImportFailure(
        "malformed-input",
        "导入内容包含缺失的备注目标节点。",
      )
    }
    node.notesMarkdown = [node.notesMarkdown, note.trim()]
      .filter(Boolean)
      .join("\n\n")
  }

  document(): MindDocument {
    if (this.value.roots.length === 0) {
      throw new ImportFailure(
        "empty-document",
        "文件中没有可导入的主题。",
      )
    }
    return this.value
  }
}

export function plainNodeText(
  plainText: string,
  href?: string,
): NodeText {
  return {
    plainText: plainText.trim() || "未命名主题",
    marks: href
      ? [{ from: 0, to: plainText.trim().length, href }]
      : [],
  }
}

export function fileNameTitle(fileName: string): string {
  const name = fileName.split(/[\\/]/).at(-1) ?? fileName
  return name.replace(/\.[^.]+$/, "").trim() || "未命名导图"
}

export function sanitizeHref(value: string | null): string | undefined {
  if (!value) {
    return undefined
  }
  try {
    const url = new URL(value)
    return ["http:", "https:", "mailto:"].includes(url.protocol)
      ? url.toString()
      : undefined
  } catch {
    return undefined
  }
}

export function safeColor(value: string | null): string | undefined {
  if (!value) {
    return undefined
  }
  return /^#[0-9a-f]{3,8}$/i.test(value) ? value : undefined
}

export function newId(): string {
  return globalThis.crypto.randomUUID()
}

export function assertImportDepth(depth: number): void {
  if (depth > MAX_IMPORT_DEPTH) {
    throw new ImportFailure(
      "malformed-input",
      `导入内容的层级超过 ${MAX_IMPORT_DEPTH} 层限制。`,
    )
  }
}
