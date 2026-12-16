import type { NodeStyle } from "../../domain/document/types"
import {
  ImportedDocumentBuilder,
  assertImportDepth,
  fileNameTitle,
  newId,
  plainNodeText,
  safeColor,
  sanitizeHref,
} from "../model"
import {
  directChildren,
  hasXmlRoot,
  parseXmlDocument,
  richContentToMarkdown,
} from "../xml"
import { type ImportAdapter } from "../types"
import {
  sanitizeMarkdown,
  type MarkdownSanitizationIssue,
} from "../markdown/sanitizeMarkdown"

export const freemindImporter: ImportAdapter = {
  id: "freemind",
  label: "FreeMind",
  extensions: [".mm"],
  capabilities: ["hierarchy", "notes", "links", "folded", "styles"],
  async detect(input) {
    const contentScore =
      hasXmlRoot(input.text, "map") &&
      /<node(?:\s|>)/i.test(input.text)
        ? 0.98
        : 0
    return Math.max(
      contentScore,
      /\.mm$/i.test(input.fileName) ? 0.45 : 0,
    )
  },
  async import(input) {
    const xml = parseXmlDocument(input.text, "map")
    const builder = new ImportedDocumentBuilder(fileNameTitle(input.fileName))
    const canonicalIds = new Map<string, string>()
    const arrows: Array<{ sourceId: string; targetSourceId: string }> = []

    for (const rootNode of directChildren(xml.documentElement, "node")) {
      importFreeMindNode(
        builder,
        rootNode,
        null,
        canonicalIds,
        arrows,
        1,
      )
    }
    const document = builder.document()
    document.title =
      document.nodes[document.roots[0].nodeId]?.text.plainText ??
      document.title

    for (const arrow of arrows) {
      const targetNodeId = canonicalIds.get(arrow.targetSourceId)
      if (!targetNodeId) {
        builder.warnings.push({
          code: "missing-arrow-target",
          kind: "ignored",
          message: "指向缺失节点的 FreeMind 箭头未导入。",
        })
        continue
      }
      document.associations.push({
        id: newId(),
        sourceNodeId: arrow.sourceId,
        targetNodeId,
        label: "",
        style: { endArrow: "arrow" },
      })
    }

    builder.warnings.push({
      code: "freemind-preserved",
      kind: "notice",
      message:
        "已保留 FreeMind 的主题层级、备注、链接、折叠状态、基础样式和节点箭头。",
    })
    return { document, warnings: builder.warnings }
  },
}

const knownNodeAttributes = new Set([
  "ID",
  "TEXT",
  "FOLDED",
  "LINK",
  "COLOR",
  "BACKGROUND_COLOR",
  "STYLE",
])

function importFreeMindNode(
  builder: ImportedDocumentBuilder,
  source: Element,
  parentId: string | null,
  canonicalIds: Map<string, string>,
  arrows: Array<{ sourceId: string; targetSourceId: string }>,
  depth: number,
): void {
  assertImportDepth(depth)
  const sourceId = source.getAttribute("ID") ?? newId()
  const rawHref = source.getAttribute("LINK")
  const href = sanitizeHref(rawHref)
  if (rawHref && !href) {
    builder.warnings.push({
      code: "unsafe-link-ignored",
      kind: "ignored",
      message: "不安全或无效的 FreeMind 链接未导入。",
    })
  }
  const unknownAttributes = [...source.attributes].filter(
    (attribute) => !knownNodeAttributes.has(attribute.name),
  )
  const ignoredChildren = directChildren(source).filter((child) =>
    ["icon", "attribute", "hook"].includes(child.localName.toLowerCase()),
  )
  const unsupportedStyleChildren = directChildren(source).filter((child) =>
    ["edge", "cloud"].includes(child.localName.toLowerCase()),
  )
  if (unknownAttributes.length > 0 || ignoredChildren.length > 0) {
    builder.warnings.push({
      code: "unknown-freemind-data",
      kind: "ignored",
      message: "未识别的 FreeMind 属性、图标或扩展数据已忽略。",
    })
  }
  if (unsupportedStyleChildren.length > 0) {
    builder.warnings.push({
      code: "freemind-style-data-degraded",
      kind: "degraded",
      message: "FreeMind 的连线或云朵样式已使用默认样式。",
    })
  }

  const style = readFreeMindStyle(builder, source)
  const note = directChildren(source, "richcontent").find(
    (element) => element.getAttribute("TYPE")?.toUpperCase() === "NOTE",
  )
  const notesMarkdown = note
    ? sanitizeMarkdown(
        richContentToMarkdown(note, () => {
          builder.warnings.push({
            code: "unsafe-rich-link-ignored",
            kind: "ignored",
            message: "不安全或无效的 FreeMind 备注链接未导入。",
          })
        }),
        (issue) => warnFreeMindMarkdownIssue(builder, issue),
      )
    : ""
  const node = builder.addNode({
    parentId,
    text: plainNodeText(
      source.getAttribute("TEXT") ?? richContentNodeText(source),
      href,
    ),
    notesMarkdown,
    folded: source.getAttribute("FOLDED")?.toLowerCase() === "true",
    style,
  })
  canonicalIds.set(sourceId, node.id)

  for (const arrow of directChildren(source, "arrowlink")) {
    const targetSourceId = arrow.getAttribute("DESTINATION")
    if (
      [...arrow.attributes].some(
        (attribute) => attribute.name !== "DESTINATION",
      )
    ) {
      builder.warnings.push({
        code: "arrow-style-degraded",
        kind: "degraded",
        message: "FreeMind 箭头的颜色、线型或标签已使用默认样式。",
      })
    }
    if (targetSourceId) {
      arrows.push({ sourceId: node.id, targetSourceId })
    } else {
      builder.warnings.push({
        code: "missing-arrow-target",
        kind: "ignored",
        message: "缺少目标节点的 FreeMind 箭头未导入。",
      })
    }
  }
  for (const child of directChildren(source, "node")) {
    importFreeMindNode(
      builder,
      child,
      node.id,
      canonicalIds,
      arrows,
      depth + 1,
    )
  }
}

function readFreeMindStyle(
  builder: ImportedDocumentBuilder,
  source: Element,
): NodeStyle {
  const style: NodeStyle = {}
  const rawColor = source.getAttribute("COLOR")
  const rawBackgroundColor = source.getAttribute("BACKGROUND_COLOR")
  const color = safeColor(rawColor)
  const backgroundColor = safeColor(rawBackgroundColor)
  if (color) {
    style.color = color
  } else if (rawColor) {
    builder.warnings.push({
      code: "color-degraded",
      kind: "degraded",
      message: "无效的 FreeMind 文字颜色已使用默认颜色。",
    })
  }
  if (backgroundColor) {
    style.backgroundColor = backgroundColor
  } else if (rawBackgroundColor) {
    builder.warnings.push({
      code: "color-degraded",
      kind: "degraded",
      message: "无效的 FreeMind 背景颜色已使用默认颜色。",
    })
  }
  const sourceShape = source.getAttribute("STYLE")?.toLowerCase()
  if (sourceShape === "bubble") {
    style.shape = "rounded-rectangle"
  } else if (sourceShape === "fork") {
    style.shape = "rounded-rectangle"
  } else if (sourceShape) {
    builder.warnings.push({
      code: "style-degraded",
      kind: "degraded",
      message: `FreeMind 节点样式 ${sourceShape} 已使用默认样式。`,
    })
  }

  const font = directChildren(source, "font")[0]
  if (font) {
    const family = font.getAttribute("NAME")?.trim()
    const size = Number(font.getAttribute("SIZE"))
    if (family) {
      style.fontFamily = family
    }
    if (Number.isFinite(size) && size >= 6 && size <= 200) {
      style.fontSize = size
    } else if (font.hasAttribute("SIZE")) {
      builder.warnings.push({
        code: "font-size-degraded",
        kind: "degraded",
        message: "无效的 FreeMind 字号已使用默认字号。",
      })
    }
    if (font.getAttribute("BOLD")?.toLowerCase() === "true") {
      style.fontWeight = 700
    }
    if (font.getAttribute("ITALIC")?.toLowerCase() === "true") {
      builder.warnings.push({
        code: "font-style-degraded",
        kind: "degraded",
        message: "FreeMind 斜体字体已降级为普通字体。",
      })
    }
  }
  return style
}

function richContentNodeText(source: Element): string {
  const content = directChildren(source, "richcontent").find(
    (element) => element.getAttribute("TYPE")?.toUpperCase() === "NODE",
  )
  return content?.textContent?.replace(/\s+/g, " ").trim() ?? "未命名主题"
}

function warnFreeMindMarkdownIssue(
  builder: ImportedDocumentBuilder,
  issue: MarkdownSanitizationIssue,
): void {
  if (issue === "unsafe-link") {
    builder.warnings.push({
      code: "unsafe-rich-link-ignored",
      kind: "ignored",
      message: "不安全或无效的 FreeMind 备注链接未导入。",
    })
  } else if (issue === "image") {
    builder.warnings.push({
      code: "rich-image-ignored",
      kind: "ignored",
      message: "FreeMind 备注图片未导入，仅保留了替代文字。",
    })
  } else {
    builder.warnings.push({
      code: "rich-html-ignored",
      kind: "ignored",
      message: "FreeMind 备注中的不支持 HTML 已忽略。",
    })
  }
}
