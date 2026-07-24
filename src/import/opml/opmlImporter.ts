import {
  ImportedDocumentBuilder,
  assertImportDepth,
  fileNameTitle,
  plainNodeText,
  sanitizeHref,
} from "../model"
import {
  directChildren,
  elementText,
  hasXmlRoot,
  parseXmlDocument,
} from "../xml"
import { type ImportAdapter } from "../types"
import {
  sanitizeMarkdown,
  type MarkdownSanitizationIssue,
} from "../markdown/sanitizeMarkdown"

export const opmlImporter: ImportAdapter = {
  id: "opml",
  label: "OPML",
  extensions: [".opml"],
  capabilities: ["hierarchy", "notes", "links", "folded"],
  async detect(input) {
    const contentScore = hasXmlRoot(input.text, "opml") ? 0.98 : 0
    return Math.max(
      contentScore,
      /\.opml$/i.test(input.fileName) ? 0.45 : 0,
    )
  },
  async import(input) {
    const xml = parseXmlDocument(input.text, "opml")
    const title =
      elementText(xml.querySelector("head > title")) ||
      fileNameTitle(input.fileName)
    const builder = new ImportedDocumentBuilder(title)
    const body = [...xml.documentElement.children].find(
      (element) => element.localName.toLowerCase() === "body",
    )
    for (const outline of body ? directChildren(body, "outline") : []) {
      importOutline(builder, outline, null, 1)
    }
    builder.warnings.push({
      code: "opml-preserved",
      kind: "notice",
      message: "已保留 OPML 的多根主题、层级、备注、链接和折叠状态。",
    })
    return {
      document: builder.document(),
      warnings: builder.warnings,
    }
  },
}

const knownOutlineAttributes = new Set([
  "text",
  "title",
  "_note",
  "note",
  "htmlUrl",
  "url",
  "xmlUrl",
  "isOpen",
])

function importOutline(
  builder: ImportedDocumentBuilder,
  outline: Element,
  parentId: string | null,
  depth: number,
): void {
  assertImportDepth(depth)
  const label =
    outline.getAttribute("text") ??
    outline.getAttribute("title") ??
    "未命名主题"
  const rawHref =
    outline.getAttribute("htmlUrl") ??
    outline.getAttribute("url") ??
    outline.getAttribute("xmlUrl")
  const href = sanitizeHref(rawHref)
  if (rawHref && !href) {
    builder.warnings.push({
      code: "unsafe-link-ignored",
      kind: "ignored",
      message: "不安全或无效的 OPML 链接未导入。",
    })
  }
  const unknownAttributes = [...outline.attributes].filter(
    (attribute) => !knownOutlineAttributes.has(attribute.name),
  )
  if (unknownAttributes.length > 0) {
    builder.warnings.push({
      code: "unknown-opml-attributes",
      kind: "ignored",
      message: `未识别的 OPML 属性已忽略：${unknownAttributes
        .map((attribute) => attribute.name)
        .join("、")}`,
    })
  }
  const node = builder.addNode({
    parentId,
    text: plainNodeText(label, href),
    notesMarkdown: sanitizeOpmlNote(
      builder,
      outline.getAttribute("_note") ??
        outline.getAttribute("note") ??
        "",
    ),
    folded:
      outline.getAttribute("isOpen")?.toLowerCase() === "false",
  })
  for (const child of directChildren(outline, "outline")) {
    importOutline(builder, child, node.id, depth + 1)
  }
}

function sanitizeOpmlNote(
  builder: ImportedDocumentBuilder,
  note: string,
): string {
  return sanitizeMarkdown(note, (issue) => {
    const warning = opmlNoteWarning(issue)
    builder.warnings.push(warning)
  })
}

function opmlNoteWarning(issue: MarkdownSanitizationIssue) {
  if (issue === "unsafe-link") {
    return {
      code: "unsafe-note-link-ignored",
      kind: "ignored" as const,
      message: "不安全或无效的 OPML 备注链接未导入。",
    }
  }
  if (issue === "image") {
    return {
      code: "note-image-ignored",
      kind: "ignored" as const,
      message: "OPML 备注图片未导入，仅保留了替代文字。",
    }
  }
  return {
    code: "note-html-ignored",
    kind: "ignored" as const,
    message: "OPML 备注中的 HTML 未导入。",
  }
}
