import { fromMarkdown } from "mdast-util-from-markdown"
import { sanitizeHref } from "../model"

export type MarkdownSanitizationIssue =
  | "unsafe-link"
  | "image"
  | "html"

interface MarkdownAstNode {
  type: string
  value?: string
  url?: string
  alt?: string
  identifier?: string
  children?: MarkdownAstNode[]
  position?: {
    start: { offset?: number }
    end: { offset?: number }
  }
}

interface SourceReplacement {
  start: number
  end: number
  value: string
}

export function sanitizeMarkdown(
  markdown: string,
  onIssue: (issue: MarkdownSanitizationIssue) => void,
): string {
  const root = fromMarkdown(markdown) as unknown as MarkdownAstNode
  const replacements: SourceReplacement[] = []
  collectReplacements(root, replacements, onIssue)
  let sanitized = markdown
  for (const replacement of replacements.sort(
    (left, right) => right.start - left.start,
  )) {
    sanitized =
      sanitized.slice(0, replacement.start) +
      replacement.value +
      sanitized.slice(replacement.end)
  }
  return sanitized.trim()
}

export function countMarkdownLinks(markdown: string): number {
  if (!markdown.trim()) {
    return 0
  }
  const root = fromMarkdown(markdown) as unknown as MarkdownAstNode
  const definitions = new Set<string>()
  visitMarkdown(root, (node) => {
    if (node.type === "definition" && node.identifier) {
      definitions.add(node.identifier)
    }
  })
  let count = 0
  visitMarkdown(root, (node) => {
    if (
      node.type === "link" ||
      (node.type === "linkReference" &&
        node.identifier &&
        definitions.has(node.identifier))
    ) {
      count += 1
    }
  })
  return count
}

function collectReplacements(
  node: MarkdownAstNode,
  replacements: SourceReplacement[],
  onIssue: (issue: MarkdownSanitizationIssue) => void,
): void {
  const start = node.position?.start.offset
  const end = node.position?.end.offset
  if (
    start !== undefined &&
    end !== undefined &&
    (node.type === "link" || node.type === "definition") &&
    !sanitizeHref(node.url ?? null)
  ) {
    onIssue("unsafe-link")
    replacements.push({
      start,
      end,
      value:
        node.type === "link"
          ? escapeMarkdownText(
              visibleMarkdownText(node.children ?? [], onIssue),
            )
          : "",
    })
    return
  }
  if (
    start !== undefined &&
    end !== undefined &&
    (node.type === "image" || node.type === "imageReference")
  ) {
    onIssue("image")
    replacements.push({
      start,
      end,
      value: escapeMarkdownText(node.alt ?? ""),
    })
    return
  }
  if (
    start !== undefined &&
    end !== undefined &&
    node.type === "html"
  ) {
    onIssue("html")
    replacements.push({ start, end, value: "" })
    return
  }
  for (const child of node.children ?? []) {
    collectReplacements(child, replacements, onIssue)
  }
}

function visibleMarkdownText(
  nodes: MarkdownAstNode[],
  onIssue: (issue: MarkdownSanitizationIssue) => void,
): string {
  return nodes
    .map((node) => {
      if (node.type === "text" || node.type === "inlineCode") {
        return node.value ?? ""
      }
      if (node.type === "image" || node.type === "imageReference") {
        onIssue("image")
        return node.alt ?? ""
      }
      if (node.type === "break") {
        return "\n"
      }
      return visibleMarkdownText(node.children ?? [], onIssue)
    })
    .join("")
}

function visitMarkdown(
  node: MarkdownAstNode,
  visitor: (node: MarkdownAstNode) => void,
): void {
  visitor(node)
  for (const child of node.children ?? []) {
    visitMarkdown(child, visitor)
  }
}

function escapeMarkdownText(value: string): string {
  return value.replace(/[\\`*{}[\]()<>#+\-.!_|~=]/g, "\\$&")
}
