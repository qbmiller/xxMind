import type {
  MindDocument,
  MindNode,
  TextMark,
} from "../domain/document/types"
import type {
  ExportWarning,
  StructuredExportAttachment,
} from "./types"

export function childrenOf(
  document: MindDocument,
  parentId: string,
): MindNode[] {
  return Object.values(document.nodes)
    .filter((node) => node.parentId === parentId)
    .sort(
      (left, right) =>
        left.order - right.order || left.id.localeCompare(right.id),
    )
}

export function primaryHref(node: MindNode): string | undefined {
  return node.text.marks.find(
    (mark) =>
      Boolean(mark.href) &&
      mark.from === 0 &&
      mark.to === node.text.plainText.length,
  )?.href
}

export function assetExportPath(
  assetId: string,
  fileName: string,
): string {
  return assetExportLocation(assetId, fileName).url
}

export function assetExportLocation(
  assetId: string,
  fileName: string,
): { path: string; url: string } {
  const safeAssetId = safePathSegment(assetId, "asset")
  const safeFileName = safePathSegment(fileName, "image")
  const path = `assets/${safeAssetId}/${safeFileName}`
  return {
    path,
    url: path
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/"),
  }
}

export function xmlEscape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
}

export function markdownEscape(value: string): string {
  return value.replace(/[\\`*{}[\]()<>#+\-.!_|~=]/g, "\\$&")
}

export function markdownNodeText(node: MindNode): string {
  const boundaries = new Set<number>([0, node.text.plainText.length])
  for (const mark of node.text.marks) {
    boundaries.add(clampOffset(mark.from, node.text.plainText.length))
    boundaries.add(clampOffset(mark.to, node.text.plainText.length))
  }
  const offsets = [...boundaries].sort((left, right) => left - right)
  return offsets
    .slice(0, -1)
    .map((from, index) => {
      const to = offsets[index + 1]
      const marks = node.text.marks.filter(
        (mark) => mark.from <= from && mark.to >= to,
      )
      return wrapMarkdown(
        markdownEscape(node.text.plainText.slice(from, to)),
        marks,
      )
    })
    .join("")
}

export function documentFeatureWarnings(
  document: MindDocument,
  capabilities: {
    associations?: boolean
    summaries?: boolean
    images?: boolean
    styles?: boolean
    multipleRoots?: boolean
    metadata?: boolean
    textMarks?: Array<"bold" | "italic" | "underline" | "strike">
    wholeNodeLinks?: boolean
    rangedLinks?: boolean
  },
): ExportWarning[] {
  const warnings: ExportWarning[] = []
  if (!capabilities.associations && document.associations.length > 0) {
    warnings.push({
      code: "relations-degraded",
      kind: "degraded",
      message: "目标格式无法完整表达关联线，关联信息未导出。",
    })
  }
  if (!capabilities.summaries && document.summaries.length > 0) {
    warnings.push({
      code: "summaries-degraded",
      kind: "degraded",
      message: "目标格式无法完整表达总结关系，总结关系未导出。",
    })
  }
  if (
    !capabilities.images &&
    Object.values(document.nodes).some((node) => node.image)
  ) {
    warnings.push({
      code: "images-degraded",
      kind: "degraded",
      message: "目标格式无法嵌入节点图片，图片引用未导出。",
    })
  }
  if (
    !capabilities.styles &&
    Object.values(document.nodes).some(
      (node) => Object.keys(node.style).length > 0,
    )
  ) {
    warnings.push({
      code: "styles-degraded",
      kind: "degraded",
      message: "目标格式无法完整表达节点样式，已使用默认样式。",
    })
  }
  if (!capabilities.multipleRoots && document.roots.length > 1) {
    warnings.push({
      code: "multiple-roots-degraded",
      kind: "degraded",
      message: "目标格式通常只支持单根主题，多个根主题将并列写入。",
    })
  }
  if (
    !capabilities.metadata &&
    Object.values(document.nodes).some(
      (node) => node.tags.length > 0 || node.task !== null,
    )
  ) {
    warnings.push({
      code: "metadata-degraded",
      kind: "degraded",
      message: "目标格式无法表达标签或任务状态，这些元数据未导出。",
    })
  }
  if (hasUnsupportedTextMarks(document, capabilities)) {
    warnings.push({
      code: "text-marks-degraded",
      kind: "degraded",
      message: "部分标题文字格式或局部链接无法表达，已保留纯文字。",
    })
  }
  return warnings
}

export function attachNodeAsset(
  document: MindDocument,
  node: MindNode,
  assets: Record<string, Uint8Array> | undefined,
  attachments: StructuredExportAttachment[],
  warnings: ExportWarning[],
): string | undefined {
  if (!node.image) {
    return undefined
  }
  const asset = document.assets[node.image.assetId]
  const bytes = assets?.[node.image.assetId]
  if (!asset || !bytes) {
    if (!warnings.some((warning) => warning.code === "missing-asset")) {
      warnings.push({
        code: "missing-asset",
        kind: "ignored",
        message: "部分图片资源缺失，未生成可能失效的图片引用。",
      })
    }
    return undefined
  }
  const location = assetExportLocation(asset.id, asset.fileName)
  if (!attachments.some((attachment) => attachment.path === location.path)) {
    attachments.push({ path: location.path, bytes })
  }
  return location.url
}

function wrapMarkdown(value: string, marks: TextMark[]): string {
  let output = value
  const href = marks.find((mark) => mark.href)?.href
  if (marks.some((mark) => mark.bold)) {
    output = `**${output}**`
  }
  if (marks.some((mark) => mark.italic)) {
    output = `*${output}*`
  }
  if (marks.some((mark) => mark.strike)) {
    output = `~~${output}~~`
  }
  if (href) {
    output = `[${output}](${href.replaceAll(")", "%29")})`
  }
  return output
}

function clampOffset(value: number, length: number): number {
  return Math.max(0, Math.min(value, length))
}

function hasUnsupportedTextMarks(
  document: MindDocument,
  capabilities: {
    textMarks?: Array<"bold" | "italic" | "underline" | "strike">
    wholeNodeLinks?: boolean
    rangedLinks?: boolean
  },
): boolean {
  const supported = new Set(capabilities.textMarks ?? [])
  return Object.values(document.nodes).some((node) =>
    node.text.marks.some((mark) => {
      if (
        (["bold", "italic", "underline", "strike"] as const).some(
          (name) => mark[name] && !supported.has(name),
        )
      ) {
        return true
      }
      if (!mark.href) {
        return false
      }
      const coversWholeNode =
        mark.from === 0 && mark.to === node.text.plainText.length
      return coversWholeNode
        ? !capabilities.wholeNodeLinks
        : !capabilities.rangedLinks
    }),
  )
}

function safePathSegment(value: string, fallback: string): string {
  let safe = value.replace(/[%\\/\0-\x1f]/g, (character) =>
    `%${character.codePointAt(0)!.toString(16).padStart(2, "0")}`,
  )
  if (/^\.+$/.test(safe)) {
    safe = safe.replaceAll(".", "%2e")
  }
  safe = safe.trim()
  return safe || fallback
}
