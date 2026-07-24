import { fromMarkdown } from "mdast-util-from-markdown"
import type {
  Heading,
  List,
  ListItem,
  PhrasingContent,
  RootContent,
} from "mdast"
import type { NodeText, TextMark } from "../../domain/document/types"
import {
  ImportedDocumentBuilder,
  assertImportDepth,
  fileNameTitle,
  sanitizeHref,
} from "../model"
import { ImportFailure, type ImportAdapter } from "../types"
import {
  sanitizeMarkdown,
  type MarkdownSanitizationIssue,
} from "./sanitizeMarkdown"

export const markdownImporter: ImportAdapter = {
  id: "markdown",
  label: "Markdown",
  extensions: [".md", ".markdown"],
  capabilities: ["hierarchy", "notes", "links"],
  async detect(input) {
    const contentScore = /^(#{1,6}\s+|[-*+]\s+)/m.test(input.text)
      ? 0.9
      : 0
    return Math.max(
      contentScore,
      /\.(md|markdown)$/i.test(input.fileName) ? 0.45 : 0,
    )
  },
  async import(input) {
    if (!input.text.trim()) {
      throw new ImportFailure(
        "empty-document",
        "Markdown 文件中没有可导入的内容。",
      )
    }
    const tree = fromMarkdown(input.text)
    const builder = new ImportedDocumentBuilder(fileNameTitle(input.fileName))
    const linkDefinitions = new Map<string, string>()
    for (const child of tree.children) {
      if (child.type === "definition") {
        const href = sanitizeHref(child.url)
        if (href) {
          linkDefinitions.set(child.identifier, href)
        }
      }
    }
    const headingStack: Array<{ depth: number; nodeId: string }> = []
    let currentNodeId: string | null = null
    let previousHeadingDepth = 0

    for (const child of tree.children) {
      if (child.type === "heading") {
        const text = markdownNodeText(
          builder,
          child.children,
          linkDefinitions,
        )
        while (
          headingStack.at(-1) &&
          headingStack.at(-1)!.depth >= child.depth
        ) {
          headingStack.pop()
        }
        if (
          previousHeadingDepth > 0 &&
          child.depth > previousHeadingDepth + 1
        ) {
          builder.warnings.push({
            code: "heading-level-gap",
            kind: "degraded",
            message: "跳级标题已附加到最近的上级标题。",
          })
        }
        const node = builder.addNode({
          parentId: headingStack.at(-1)?.nodeId ?? null,
          text,
        })
        headingStack.push({ depth: child.depth, nodeId: node.id })
        currentNodeId = node.id
        previousHeadingDepth = child.depth
        continue
      }

      if (child.type === "list") {
        importList(
          builder,
          child,
          currentNodeId,
          input.text,
          linkDefinitions,
          1,
        )
        continue
      }

      if (child.type === "paragraph") {
        if (!currentNodeId) {
          currentNodeId = builder.addNode({
            parentId: null,
            text: markdownNodeText(
              builder,
              child.children,
              linkDefinitions,
            ),
          }).id
        } else {
          builder.appendNodeNote(
            currentNodeId,
            noteForNode(builder, input.text, child),
          )
        }
        continue
      }

      if (child.type === "html") {
        builder.warnings.push({
          code: "html-ignored",
          kind: "ignored",
          message: "内嵌 HTML 未导入，以避免执行不可信内容。",
        })
        continue
      }

      if (currentNodeId) {
        const source = noteForNode(builder, input.text, child)
        if (source) {
          builder.appendNodeNote(currentNodeId, source)
        }
      }
    }

    builder.warnings.push({
      code: "markdown-preserved",
      kind: "notice",
      message:
        "已保留 Markdown 的主题层级、备注、链接以及粗体、斜体和删除线。",
    })
    return {
      document: builder.document(),
      warnings: builder.warnings,
    }
  },
}

function importList(
  builder: ImportedDocumentBuilder,
  list: List,
  parentId: string | null,
  source: string,
  linkDefinitions: ReadonlyMap<string, string>,
  depth: number,
): void {
  assertImportDepth(depth)
  for (const item of list.children) {
    importListItem(
      builder,
      item,
      parentId,
      source,
      linkDefinitions,
      depth,
    )
  }
}

function importListItem(
  builder: ImportedDocumentBuilder,
  item: ListItem,
  parentId: string | null,
  source: string,
  linkDefinitions: ReadonlyMap<string, string>,
  depth: number,
): void {
  const paragraph = item.children.find(
    (child) => child.type === "paragraph",
  )
  const text =
    paragraph?.type === "paragraph"
      ? markdownNodeText(builder, paragraph.children, linkDefinitions)
      : { plainText: "未命名主题", marks: [] }
  const node = builder.addNode({ parentId, text })

  for (const child of item.children) {
    if (child.type === "list") {
      importList(
        builder,
        child,
        node.id,
        source,
        linkDefinitions,
        depth + 1,
      )
    } else if (child !== paragraph) {
      const note = noteForNode(builder, source, child)
      if (note) {
        builder.appendNodeNote(node.id, note)
      }
    }
  }
}

function markdownNodeText(
  builder: ImportedDocumentBuilder,
  children: PhrasingContent[],
  linkDefinitions: ReadonlyMap<string, string>,
): NodeText {
  return phrasingToNodeText(children, {
    unsafeLink: () => warnUnsafeLink(builder),
    referenceHref: (identifier) => linkDefinitions.get(identifier),
    image: () => warnImage(builder),
    html: () => warnHtml(builder),
    inlineCode: () => {
      builder.warnings.push({
        code: "inline-code-degraded",
        kind: "degraded",
        message: "Markdown 行内代码已保留文字，但未保留代码样式。",
      })
    },
  })
}

interface PhrasingWarnings {
  unsafeLink: () => void
  referenceHref: (identifier: string) => string | undefined
  image: () => void
  html: () => void
  inlineCode: () => void
}

function phrasingToNodeText(
  children: PhrasingContent[],
  warnings: PhrasingWarnings,
): NodeText {
  const output = { text: "", marks: [] as TextMark[] }
  for (const child of children) {
    appendPhrasing(output, child, {}, warnings)
  }
  const plainText = output.text.trim()
  const leading = leadingWhitespace(output.text)
  return {
    plainText,
    marks: output.marks
      .map((mark) => ({
        ...mark,
        from: clampMarkOffset(mark.from - leading, plainText.length),
        to: clampMarkOffset(mark.to - leading, plainText.length),
      }))
      .filter((mark) => mark.to > mark.from),
  }
}

function appendPhrasing(
  output: { text: string; marks: TextMark[] },
  node: PhrasingContent,
  active: Omit<TextMark, "from" | "to">,
  warnings: PhrasingWarnings,
): void {
  if (node.type === "text" || node.type === "inlineCode") {
    if (node.type === "inlineCode") {
      warnings.inlineCode()
    }
    const start = output.text.length
    output.text += node.value
    if (Object.keys(active).length > 0 && output.text.length > start) {
      output.marks.push({ from: start, to: output.text.length, ...active })
    }
    return
  }
  if (node.type === "break") {
    output.text += "\n"
    return
  }
  if (node.type === "image" || node.type === "imageReference") {
    warnings.image()
    output.text += node.alt ?? ""
    return
  }
  if (node.type === "html") {
    warnings.html()
    return
  }
  if (!("children" in node)) {
    return
  }
  const nextActive = { ...active }
  if (node.type === "strong") {
    nextActive.bold = true
  } else if (node.type === "emphasis") {
    nextActive.italic = true
  } else if (node.type === "delete") {
    nextActive.strike = true
  } else if (node.type === "link") {
    const href = sanitizeHref(node.url)
    if (href) {
      nextActive.href = href
    } else {
      warnings.unsafeLink()
    }
  } else if (node.type === "linkReference") {
    const href = warnings.referenceHref(node.identifier)
    if (href) {
      nextActive.href = href
    } else {
      warnings.unsafeLink()
    }
  }
  for (const child of node.children as PhrasingContent[]) {
    appendPhrasing(output, child, nextActive, warnings)
  }
}

function noteForNode(
  builder: ImportedDocumentBuilder,
  source: string,
  node: RootContent,
): string {
  const start = node.position?.start.offset
  const end = node.position?.end.offset
  if (start === undefined || end === undefined) {
    return ""
  }
  return sanitizeMarkdown(source.slice(start, end), (issue) =>
    warnMarkdownSanitization(builder, issue),
  )
}

function warnMarkdownSanitization(
  builder: ImportedDocumentBuilder,
  issue: MarkdownSanitizationIssue,
): void {
  if (issue === "unsafe-link") {
    warnUnsafeLink(builder)
  } else if (issue === "image") {
    warnImage(builder)
  } else {
    warnHtml(builder)
  }
}

function warnUnsafeLink(builder: ImportedDocumentBuilder): void {
  builder.warnings.push({
    code: "unsafe-link-ignored",
    kind: "ignored",
    message: "不安全或无效的 Markdown 链接未导入。",
  })
}

function warnImage(builder: ImportedDocumentBuilder): void {
  builder.warnings.push({
    code: "image-ignored",
    kind: "ignored",
    message: "Markdown 图片未导入，仅保留了替代文字。",
  })
}

function warnHtml(builder: ImportedDocumentBuilder): void {
  builder.warnings.push({
    code: "html-ignored",
    kind: "ignored",
    message: "内嵌 HTML 未导入，以避免执行不可信内容。",
  })
}

function leadingWhitespace(value: string): number {
  return value.length - value.trimStart().length
}

function clampMarkOffset(value: number, textLength: number): number {
  return Math.max(0, Math.min(textLength, value))
}
