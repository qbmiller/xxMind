import type {
  MindDocument,
  NodeStyle,
} from "../../domain/document/types"
import type { LayoutResult } from "../../features/layout/types"
import { resolveNodeStyle } from "../../features/styles/styleResolver"
import { calculateSummaryGeometry } from "../../features/relations/summaryGeometry"
import type { NativeAsset } from "../../io/nativeDocument"
import { assetExportLocation, primaryHref } from "../model"
import type { ExportWarning } from "../types"
import indexHtml from "./viewer/index.html?raw"
import viewerCss from "./viewer/viewer.css?raw"
import viewerJavaScript from "./viewer/viewer.ts?raw"

export interface HtmlViewerNode {
  id: string
  parentId: string | null
  text: string
  notesMarkdown: string
  href?: string
  folded: boolean
  position: { x: number; y: number }
  size: { width: number; height: number }
  style: NodeStyle
  imageUrl?: string
  imageAlt?: string
  tags: string[]
  taskCompleted?: boolean
}

export interface HtmlViewerEdge {
  source: string
  target: string
  kind: "branch" | "association"
  color: string
  width: number
  dash: number[]
}

export interface HtmlViewerSummary {
  id: string
  memberNodeIds: string[]
  summaryNodeId: string
  bracketPath: string
  connector: { from: { x: number; y: number }; to: { x: number; y: number } }
  color: string
  width: number
  dash: number[]
}

export interface HtmlViewerModel {
  title: string
  canvasColor: string
  nodes: Record<string, HtmlViewerNode>
  edges: HtmlViewerEdge[]
  summaries: HtmlViewerSummary[]
}

export interface HtmlExportFile {
  path: string
  bytes: Uint8Array
}

export interface HtmlExportResult {
  files: HtmlExportFile[]
  warnings: ExportWarning[]
}

export function expandedDocumentForHtmlExport(
  document: MindDocument,
): MindDocument {
  return {
    ...document,
    nodes: Object.fromEntries(
      Object.entries(document.nodes).map(([nodeId, node]) => [
        nodeId,
        { ...node, folded: false },
      ]),
    ),
  }
}

export function createHtmlViewerModel(
  document: MindDocument,
  layout: LayoutResult,
): HtmlViewerModel {
  const nodes: Record<string, HtmlViewerNode> = {}
  for (const layoutNode of Object.values(layout.nodes)) {
    const node = document.nodes[layoutNode.id]
    if (!node) {
      continue
    }
    const asset = node.image
      ? document.assets[node.image.assetId]
      : undefined
    nodes[node.id] = {
      id: node.id,
      parentId: node.parentId,
      text: node.text.plainText,
      notesMarkdown: node.notesMarkdown,
      href: primaryHref(node),
      folded: node.folded,
      position: layoutNode.position,
      size: {
        width: layoutNode.width,
        height: layoutNode.height,
      },
      style: resolveNodeStyle(document, node.id),
      imageUrl: asset
        ? assetExportLocation(asset.id, asset.fileName).url
        : undefined,
      imageAlt: asset?.fileName,
      tags: [...node.tags],
      taskCompleted: node.task?.completed,
    }
  }
  return {
    title: document.title,
    canvasColor: document.theme.canvasColor,
    nodes,
    edges: [
      ...layout.edges
      .filter((edge) => nodes[edge.source] && nodes[edge.target])
      .map((edge) => ({
        source: edge.source,
        target: edge.target,
        kind: "branch" as const,
        color:
          resolveNodeStyle(document, edge.target).branchColor ?? "#65a9c8",
        width:
          resolveNodeStyle(document, edge.target).branchWidth ?? 1.5,
        dash:
          resolveNodeStyle(document, edge.target).branchDash ?? [],
      })),
      ...document.associations
        .filter(
          (association) =>
            nodes[association.sourceNodeId] &&
            nodes[association.targetNodeId],
        )
        .map((association) => ({
          source: association.sourceNodeId,
          target: association.targetNodeId,
          kind: "association" as const,
          color: association.style.color ?? "#7b70b8",
          width: association.style.width ?? 1.75,
          dash: association.style.dash ?? [],
        })),
    ],
    summaries: document.summaries.flatMap((summary) => {
      const geometry = calculateSummaryGeometry(summary, layout)
      if (!geometry) {
        return []
      }
      return [
        {
          id: summary.id,
          memberNodeIds: [...summary.memberNodeIds],
          summaryNodeId: summary.summaryNodeId,
          bracketPath: geometry.bracketPath,
          connector: geometry.connector,
          color: summary.style.color ?? "#6f7782",
          width: summary.style.width ?? 1.75,
          dash: summary.style.dash ?? [],
        },
      ]
    }),
  }
}

export function createHtmlExport(
  document: MindDocument,
  layout: LayoutResult,
  assets: Record<string, NativeAsset>,
): HtmlExportResult {
  const model = createHtmlViewerModel(document, layout)
  const serializedModel = JSON.stringify(model)
    .replaceAll("<", "\\u003c")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029")
  const files: HtmlExportFile[] = [
    textFile("index.html", indexHtml),
    textFile("viewer.css", viewerCss),
    textFile("viewer.js", viewerJavaScript),
    textFile(
      "data.js",
      `globalThis.__XXMIND_VIEWER_DATA__ = ${serializedModel};\n`,
    ),
  ]
  const warnings: ExportWarning[] = []
  for (const [assetId, record] of Object.entries(document.assets)) {
    const nativeAsset = assets[assetId]
    if (!nativeAsset) {
      warnings.push({
        code: "missing-asset",
        kind: "ignored",
        message: `图片资源“${record.fileName}”缺失，离线查看器中不会显示。`,
      })
      continue
    }
    files.push({
      path: assetExportLocation(record.id, record.fileName).path,
      bytes: new Uint8Array(nativeAsset.bytes),
    })
  }
  return { files, warnings }
}

function textFile(path: string, content: string): HtmlExportFile {
  return {
    path,
    bytes: new TextEncoder().encode(content),
  }
}
