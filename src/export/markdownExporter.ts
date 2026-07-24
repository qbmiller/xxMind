import type { MindDocument, MindNode } from "../domain/document/types"
import {
  attachNodeAsset,
  childrenOf,
  documentFeatureWarnings,
  markdownEscape,
  markdownNodeText,
} from "./model"
import type {
  ExportWarning,
  StructuredExportAttachment,
  StructuredExporter,
} from "./types"

export const markdownExporter: StructuredExporter = {
  id: "markdown",
  label: "Markdown",
  fileExtension: ".md",
  mediaType: "text/markdown",
  async export({ document, assets }) {
    const warnings = documentFeatureWarnings(document, {
      images: true,
      multipleRoots: true,
      textMarks: ["bold", "italic", "strike"],
      wholeNodeLinks: true,
      rangedLinks: true,
    })
    const attachments: StructuredExportAttachment[] = []
    const lines: string[] = []
    for (const root of document.roots) {
      const node = document.nodes[root.nodeId]
      if (node) {
        renderNode(document, node, 1, lines, warnings, attachments, assets)
      }
    }
    return {
      content: `${lines.join("\n").trim()}\n`,
      mediaType: this.mediaType,
      fileExtension: this.fileExtension,
      warnings,
      attachments,
    }
  },
}

function renderNode(
  document: MindDocument,
  node: MindNode,
  depth: number,
  lines: string[],
  warnings: ExportWarning[],
  attachments: StructuredExportAttachment[],
  assets: Record<string, Uint8Array> | undefined,
): void {
  if (depth > 6) {
    renderDeepListNode(
      document,
      node,
      depth,
      lines,
      warnings,
      attachments,
      assets,
    )
    return
  }
  const headingDepth = Math.min(depth, 6)
  lines.push(`${"#".repeat(headingDepth)} ${markdownNodeText(node)}`, "")
  if (node.notesMarkdown.trim()) {
    lines.push(node.notesMarkdown.trim(), "")
  }
  if (node.image) {
    const asset = document.assets[node.image.assetId]
    const path = attachNodeAsset(
      document,
      node,
      assets,
      attachments,
      warnings,
    )
    if (asset && path) {
      lines.push(
        `![${markdownEscape(asset.fileName)}](${path})`,
        "",
      )
    }
  }
  for (const child of childrenOf(document, node.id)) {
    renderNode(
      document,
      child,
      depth + 1,
      lines,
      warnings,
      attachments,
      assets,
    )
  }
}

function renderDeepListNode(
  document: MindDocument,
  node: MindNode,
  depth: number,
  lines: string[],
  warnings: ExportWarning[],
  attachments: StructuredExportAttachment[],
  assets: Record<string, Uint8Array> | undefined,
): void {
  if (!warnings.some((warning) => warning.code === "depth-as-list")) {
    warnings.push({
      code: "depth-as-list",
      kind: "notice",
      message: "第七层及更深主题已用嵌套列表表示，以保留层级。",
    })
  }
  const indent = "  ".repeat(depth - 7)
  lines.push(`${indent}- ${markdownNodeText(node)}`)
  if (node.notesMarkdown.trim()) {
    for (const noteLine of node.notesMarkdown.trim().split("\n")) {
      lines.push(`${indent}  > ${noteLine}`)
    }
  }
  if (node.image) {
    const asset = document.assets[node.image.assetId]
    const path = attachNodeAsset(
      document,
      node,
      assets,
      attachments,
      warnings,
    )
    if (asset && path) {
      lines.push(`${indent}  ![${markdownEscape(asset.fileName)}](${path})`)
    }
  }
  for (const child of childrenOf(document, node.id)) {
    renderDeepListNode(
      document,
      child,
      depth + 1,
      lines,
      warnings,
      attachments,
      assets,
    )
  }
  if (depth === 7) {
    lines.push("")
  }
}
