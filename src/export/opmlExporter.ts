import type { MindDocument, MindNode } from "../domain/document/types"
import {
  childrenOf,
  documentFeatureWarnings,
  primaryHref,
  xmlEscape,
} from "./model"
import type { StructuredExporter } from "./types"

export const opmlExporter: StructuredExporter = {
  id: "opml",
  label: "OPML",
  fileExtension: ".opml",
  mediaType: "application/xml",
  async export({ document }) {
    const warnings = documentFeatureWarnings(document, {
      multipleRoots: true,
      wholeNodeLinks: true,
    })
    const roots = document.roots
      .map((root) => document.nodes[root.nodeId])
      .filter((node): node is MindNode => Boolean(node))
      .map((node) => renderOutline(document, node, 2))
      .join("\n")
    return {
      content: [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<opml version="2.0">',
        "  <head>",
        `    <title>${xmlEscape(document.title)}</title>`,
        "  </head>",
        "  <body>",
        roots,
        "  </body>",
        "</opml>",
        "",
      ].join("\n"),
      mediaType: this.mediaType,
      fileExtension: this.fileExtension,
      warnings,
      attachments: [],
    }
  },
}

function renderOutline(
  document: MindDocument,
  node: MindNode,
  depth: number,
): string {
  const indent = "  ".repeat(depth)
  const attributes = [`text="${xmlEscape(node.text.plainText)}"`]
  if (node.notesMarkdown.trim()) {
    attributes.push(`_note="${xmlEscape(node.notesMarkdown.trim())}"`)
  }
  const href = primaryHref(node)
  if (href) {
    attributes.push(`htmlUrl="${xmlEscape(href)}"`)
  }
  if (node.folded) {
    attributes.push('isOpen="false"')
  }
  const children = childrenOf(document, node.id)
  if (children.length === 0) {
    return `${indent}<outline ${attributes.join(" ")} />`
  }
  return [
    `${indent}<outline ${attributes.join(" ")}>`,
    ...children.map((child) => renderOutline(document, child, depth + 1)),
    `${indent}</outline>`,
  ].join("\n")
}
