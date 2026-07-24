import type { MindDocument, MindNode } from "../domain/document/types"
import {
  attachNodeAsset,
  childrenOf,
  documentFeatureWarnings,
  primaryHref,
  xmlEscape,
} from "./model"
import type {
  ExportWarning,
  StructuredExportAttachment,
  StructuredExporter,
} from "./types"

export const freemindExporter: StructuredExporter = {
  id: "freemind",
  label: "FreeMind",
  fileExtension: ".mm",
  mediaType: "application/xml",
  async export({ document, assets }) {
    const warnings = documentFeatureWarnings(document, {
      associations: true,
      images: true,
      wholeNodeLinks: true,
    })
    if (
      document.associations.some(
        (association) =>
          association.label ||
          association.style.color ||
          association.style.width ||
          association.style.dash ||
          association.style.startArrow ||
          association.style.endArrow,
      )
    ) {
      warnings.push({
        code: "relation-style-degraded",
        kind: "degraded",
        message: "FreeMind 箭头仅保留目标和结束箭头，其他关联样式已降级。",
      })
    }
    const attachments: StructuredExportAttachment[] = []
    const rootNodes = document.roots
      .map((root) => document.nodes[root.nodeId])
      .filter((node): node is MindNode => Boolean(node))
    const roots =
      rootNodes.length <= 1
        ? rootNodes
            .map((node) =>
              renderNode(document, node, 1, warnings, attachments, assets),
            )
            .join("\n")
        : renderVirtualRoot(document, rootNodes, warnings, attachments, assets)
    return {
      content: [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<map version="1.0.1">',
        roots,
        "</map>",
        "",
      ].join("\n"),
      mediaType: this.mediaType,
      fileExtension: this.fileExtension,
      warnings,
      attachments,
    }
  },
}

function renderVirtualRoot(
  document: MindDocument,
  roots: MindNode[],
  warnings: ExportWarning[],
  attachments: StructuredExportAttachment[],
  assets: Record<string, Uint8Array> | undefined,
): string {
  let id = "xxmind-export-root"
  while (document.nodes[id]) {
    id = `${id}-x`
  }
  return [
    `  <node ID="${id}" TEXT="${xmlEscape(document.title || "xxMind")}">`,
    ...roots.map((node) =>
      renderNode(document, node, 2, warnings, attachments, assets),
    ),
    "  </node>",
  ].join("\n")
}

function renderNode(
  document: MindDocument,
  node: MindNode,
  depth: number,
  warnings: ExportWarning[],
  attachments: StructuredExportAttachment[],
  assets: Record<string, Uint8Array> | undefined,
): string {
  const indent = "  ".repeat(depth)
  const attributes = [
    `ID="${xmlEscape(node.id)}"`,
    `TEXT="${xmlEscape(node.text.plainText)}"`,
  ]
  if (node.folded) {
    attributes.push('FOLDED="true"')
  }
  const href = primaryHref(node)
  if (href) {
    attributes.push(`LINK="${xmlEscape(href)}"`)
  }
  if (node.style.color) {
    attributes.push(`COLOR="${xmlEscape(node.style.color)}"`)
  }
  if (node.style.backgroundColor) {
    attributes.push(
      `BACKGROUND_COLOR="${xmlEscape(node.style.backgroundColor)}"`,
    )
  }
  if (node.style.shape === "rounded-rectangle") {
    attributes.push('STYLE="bubble"')
  } else if (node.style.shape === "underline") {
    attributes.push('STYLE="fork"')
  } else if (
    node.style.shape &&
    !warnings.some((warning) => warning.code === "shape-degraded")
  ) {
    warnings.push({
      code: "shape-degraded",
      kind: "degraded",
      message: "部分节点形状无法由 FreeMind 表达，已使用默认形状。",
    })
  }

  const body: string[] = []
  if (node.style.fontFamily || node.style.fontSize || node.style.fontWeight) {
    body.push(
      `${indent}  <font${fontAttributes(node).join("")} />`,
    )
  }
  if (node.notesMarkdown.trim()) {
    body.push(
      `${indent}  <richcontent TYPE="NOTE"><html><body><p>${xmlEscape(
        node.notesMarkdown.trim(),
      )}</p></body></html></richcontent>`,
    )
  }
  if (node.image) {
    const uri = attachNodeAsset(
      document,
      node,
      assets,
      attachments,
      warnings,
    )
    if (uri) {
      body.push(
        `${indent}  <hook NAME="ExternalObject" URI="${xmlEscape(
          uri,
        )}" />`,
      )
    }
  }
  for (const association of document.associations.filter(
    (candidate) => candidate.sourceNodeId === node.id,
  )) {
    body.push(
      `${indent}  <arrowlink DESTINATION="${xmlEscape(
        association.targetNodeId,
      )}" />`,
    )
  }
  body.push(
    ...childrenOf(document, node.id).map((child) =>
      renderNode(
        document,
        child,
        depth + 1,
        warnings,
        attachments,
        assets,
      ),
    ),
  )
  if (body.length === 0) {
    return `${indent}<node ${attributes.join(" ")} />`
  }
  return [
    `${indent}<node ${attributes.join(" ")}>`,
    ...body,
    `${indent}</node>`,
  ].join("\n")
}

function fontAttributes(node: MindNode): string[] {
  const attributes: string[] = []
  if (node.style.fontFamily) {
    attributes.push(` NAME="${xmlEscape(node.style.fontFamily)}"`)
  }
  if (node.style.fontSize) {
    attributes.push(` SIZE="${node.style.fontSize}"`)
  }
  if ((node.style.fontWeight ?? 0) >= 600) {
    attributes.push(' BOLD="true"')
  }
  return attributes
}
