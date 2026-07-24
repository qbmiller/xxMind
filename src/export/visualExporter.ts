import type { MindDocument } from "../domain/document/types"
import { layoutMindDocument } from "../features/layout/elkAdapter"
import type {
  LayoutDocument,
  LayoutNode,
  LayoutResult,
} from "../features/layout/types"
import { resolveNodeStyle } from "../features/styles/styleResolver"
import { calculateSummaryGeometry } from "../features/relations/summaryGeometry"
import { primaryHref, xmlEscape } from "./model"
import type {
  PdfPageMode,
  VisualExportOptions,
  VisualExportResult,
} from "./types"

const EXPORT_PADDING = 32
const PDF_TILE_WIDTH = 1120
const PDF_TILE_HEIGHT = 792
const MAX_RASTER_SIDE = 8192

export interface RasterizedPdfPage {
  jpeg: Uint8Array
  width: number
  height: number
}

export interface VisualExportDependencies {
  layoutDocument?: LayoutDocument
  rasterizePng?: (
    svg: string,
    width: number,
    height: number,
    scale: number,
  ) => Promise<Uint8Array>
  rasterizePdfPages?: (
    svg: string,
    width: number,
    height: number,
    mode: PdfPageMode,
  ) => Promise<RasterizedPdfPage[]>
  assetDataUrls?: Record<string, string>
}

export async function exportVisualDocument(
  document: MindDocument,
  options: VisualExportOptions,
  dependencies: VisualExportDependencies = {},
): Promise<VisualExportResult> {
  const layout = await (
    dependencies.layoutDocument ?? layoutMindDocument
  )(document)
  const selectedIds =
    options.scope === "selection"
      ? new Set(options.selectedNodeIds ?? [])
      : new Set(Object.keys(layout.nodes))
  const includedIds = new Set(
    [...selectedIds].filter((nodeId) => layout.nodes[nodeId]),
  )
  if (includedIds.size === 0) {
    throw new Error("没有可导出的节点。")
  }
  const bounds = calculateBounds(layout, includedIds)
  const width = Math.ceil(bounds.width + EXPORT_PADDING * 2)
  const height = Math.ceil(bounds.height + EXPORT_PADDING * 2)
  const svg = renderSvg(
    document,
    layout,
    includedIds,
    bounds,
    width,
    height,
    options.transparent ?? false,
    dependencies.assetDataUrls ?? {},
  )
  const warnings = visualExportWarnings(document, includedIds, dependencies)

  if (options.format === "svg") {
    return {
      data: svg,
      mediaType: "image/svg+xml",
      fileExtension: ".svg",
      width,
      height,
      pageCount: 1,
      warnings,
    }
  }
  if (options.format === "png") {
    const rasterize = dependencies.rasterizePng ?? rasterizeSvgToPng
    const data = await rasterize(
      svg,
      width,
      height,
      options.scale ?? 2,
    )
    return {
      data,
      mediaType: "image/png",
      fileExtension: ".png",
      width,
      height,
      pageCount: 1,
      warnings,
    }
  }

  const pageMode = options.pdfPageMode ?? "single-page"
  const rasterizePages =
    dependencies.rasterizePdfPages ?? rasterizeSvgToJpegPages
  const pages = await rasterizePages(
    svg,
    width,
    height,
    pageMode,
  )
  return {
    data: buildJpegPdf(pages),
    mediaType: "application/pdf",
    fileExtension: ".pdf",
    width,
    height,
    pageCount: pages.length,
    warnings,
  }
}

interface ExportBounds {
  minX: number
  minY: number
  width: number
  height: number
}

function calculateBounds(
  layout: LayoutResult,
  includedIds: Set<string>,
): ExportBounds {
  const nodes = [...includedIds].map((nodeId) => layout.nodes[nodeId])
  const minX = Math.min(...nodes.map((node) => node.position.x))
  const minY = Math.min(...nodes.map((node) => node.position.y))
  const maxX = Math.max(
    ...nodes.map((node) => node.position.x + node.width),
  )
  const maxY = Math.max(
    ...nodes.map((node) => node.position.y + node.height),
  )
  return { minX, minY, width: maxX - minX, height: maxY - minY }
}

function renderSvg(
  document: MindDocument,
  layout: LayoutResult,
  includedIds: Set<string>,
  bounds: ExportBounds,
  width: number,
  height: number,
  transparent: boolean,
  assetDataUrls: Record<string, string>,
): string {
  const translateX = EXPORT_PADDING - bounds.minX
  const translateY = EXPORT_PADDING - bounds.minY
  const background = transparent
    ? ""
    : `<rect class="canvas-background" width="${width}" height="${height}" fill="${xmlEscape(
        document.theme.canvasColor,
      )}" />`
  const edges = layout.edges
    .filter(
      (edge) =>
        includedIds.has(edge.source) && includedIds.has(edge.target),
    )
    .map((edge) => {
      const source = layout.nodes[edge.source]
      const target = layout.nodes[edge.target]
      const targetStyle = resolveNodeStyle(document, edge.target)
      return renderLine(
        source,
        target,
        targetStyle.branchColor ?? "#55b5dc",
        targetStyle.branchWidth ?? 1.5,
        targetStyle.branchDash,
        "branch",
        targetStyle.branchStyle,
      )
    })
    .join("")
  const associations = document.associations
    .filter(
      (relation) =>
        includedIds.has(relation.sourceNodeId) &&
        includedIds.has(relation.targetNodeId),
    )
    .map((relation) =>
      renderLine(
        layout.nodes[relation.sourceNodeId],
        layout.nodes[relation.targetNodeId],
        relation.style.color ?? "#7b70b8",
        relation.style.width ?? 1.75,
        relation.style.dash,
        "association",
      ),
    )
    .join("")
  const summaries = document.summaries
    .filter(
      (summary) =>
        includedIds.has(summary.summaryNodeId) &&
        summary.memberNodeIds.every((nodeId) => includedIds.has(nodeId)),
    )
    .map((summary) => {
      const geometry = calculateSummaryGeometry(summary, layout)
      if (!geometry) {
        return ""
      }
      const color = summary.style.color ?? "#6f7782"
      const width = summary.style.width ?? 1.75
      const dash = summary.style.dash
      const dashAttribute =
        dash && dash.length > 0
          ? ` stroke-dasharray="${dash.join(" ")}"`
          : ""
      return [
        `<path class="summary-bracket" d="${geometry.bracketPath}" fill="none" stroke="${xmlEscape(
          color,
        )}" stroke-width="${width}"${dashAttribute} />`,
        `<path class="summary-connector" d="M ${geometry.connector.from.x} ${geometry.connector.from.y} L ${geometry.connector.to.x} ${geometry.connector.to.y}" fill="none" stroke="${xmlEscape(
          color,
        )}" stroke-width="${width}"${dashAttribute} />`,
      ].join("")
    })
    .join("")
  const nodes = [...includedIds]
    .map((nodeId) =>
      renderNode(
        document,
        layout.nodes[nodeId],
        assetDataUrls,
      ),
    )
    .join("")
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    background,
    `<g transform="translate(${translateX} ${translateY})">`,
    edges,
    associations,
    summaries,
    nodes,
    "</g>",
    "</svg>",
  ].join("")
}

function visualExportWarnings(
  document: MindDocument,
  includedIds: Set<string>,
  dependencies: VisualExportDependencies,
) {
  const missingImage = [...includedIds].some((nodeId) => {
    const image = document.nodes[nodeId]?.image
    return image && !dependencies.assetDataUrls?.[image.assetId]
  })
  return missingImage
    ? [
        {
          code: "missing-asset",
          kind: "ignored" as const,
          message: "部分图片资源缺失，视觉导出中未显示这些图片。",
        },
      ]
    : []
}

function renderLine(
  source: LayoutNode,
  target: LayoutNode,
  color: string,
  width: number,
  dash?: number[],
  className = "branch",
  branchStyle: "curve" | "elbow" | "straight" = "straight",
): string {
  const targetIsRight =
    target.position.x + target.width / 2 >= source.position.x + source.width / 2
  const x1 = source.position.x + (targetIsRight ? source.width : 0)
  const y1 = source.position.y + source.height / 2
  const x2 = target.position.x + (targetIsRight ? 0 : target.width)
  const y2 = target.position.y + target.height / 2
  const dashAttribute =
    dash && dash.length > 0
      ? ` stroke-dasharray="${dash.join(" ")}"`
      : ""
  const midpoint = (x1 + x2) / 2
  const path =
    branchStyle === "curve"
      ? `M ${x1} ${y1} C ${midpoint} ${y1} ${midpoint} ${y2} ${x2} ${y2}`
      : branchStyle === "elbow"
        ? `M ${x1} ${y1} H ${midpoint} V ${y2} H ${x2}`
        : `M ${x1} ${y1} L ${x2} ${y2}`
  return `<path class="${className}" d="${path}" fill="none" stroke="${xmlEscape(
    color,
  )}" stroke-width="${width}"${dashAttribute} />`
}

function renderNode(
  document: MindDocument,
  layoutNode: LayoutNode,
  assetDataUrls: Record<string, string>,
): string {
  const node = document.nodes[layoutNode.id]
  const style = resolveNodeStyle(document, node.id)
  const x = layoutNode.position.x
  const y = layoutNode.position.y
  const background = style.backgroundColor ?? "#ffffff"
  const border = style.borderColor ?? style.branchColor ?? "#aeb3bd"
  const color = style.color ?? "#40434a"
  const shape =
    style.shape === "text"
      ? ""
      : style.shape === "underline"
        ? `<line x1="${x}" y1="${y + layoutNode.height - 1}" x2="${
            x + layoutNode.width
          }" y2="${y + layoutNode.height - 1}" stroke="${xmlEscape(
            style.branchColor ?? border,
          )}" stroke-width="2" />`
      : style.shape === "ellipse"
      ? `<ellipse cx="${x + layoutNode.width / 2}" cy="${
          y + layoutNode.height / 2
        }" rx="${layoutNode.width / 2}" ry="${
          layoutNode.height / 2
        }" fill="${xmlEscape(background)}" stroke="${xmlEscape(border)}" />`
      : `<rect x="${x}" y="${y}" width="${layoutNode.width}" height="${
          layoutNode.height
        }" rx="${
          style.shape === "rounded-rectangle" ? 7 : 0
        }" fill="${xmlEscape(background)}" stroke="${xmlEscape(border)}" />`
  const imagePlacement = node.image
    ? calculateImagePlacement(node.image, layoutNode)
    : undefined
  const image = node.image
    ? renderNodeImage(
        document,
        node.image,
        assetDataUrls[node.image.assetId],
        imagePlacement,
      )
    : ""
  const textBounds = calculateTextBounds(layoutNode, node.image, imagePlacement)
  const textLines = node.text.plainText.split("\n")
  const lineHeight = (style.fontSize ?? 14) * 1.3
  const textStartY =
    textBounds.y +
    textBounds.height / 2 -
    ((textLines.length - 1) * lineHeight) / 2 +
    5
  const text = `<text x="${textBounds.x + textBounds.width / 2}" y="${
    textStartY
  }" fill="${xmlEscape(color)}" font-family="${xmlEscape(
    style.fontFamily ?? "sans-serif",
  )}" font-size="${style.fontSize ?? 14}" font-weight="${
    style.fontWeight ?? 400
  }" text-anchor="middle">${textLines
    .map(
      (line, index) =>
        `<tspan x="${textBounds.x + textBounds.width / 2}" dy="${
          index === 0 ? 0 : lineHeight
        }">${xmlEscape(line)}</tspan>`,
    )
    .join("")}</text>`
  const href = primaryHref(node)
  const content = `${shape}${image}${text}`
  return href
    ? `<a href="${xmlEscape(href)}" target="_blank">${content}</a>`
    : content
}

function renderNodeImage(
  document: MindDocument,
  image: NonNullable<MindDocument["nodes"][string]["image"]>,
  dataUrl: string | undefined,
  placement: ImagePlacement | undefined,
): string {
  const asset = document.assets[image.assetId]
  if (!asset || !dataUrl || !placement) {
    return ""
  }
  return `<image href="${xmlEscape(dataUrl)}" x="${placement.x}" y="${placement.y}" width="${placement.width}" height="${placement.height}" preserveAspectRatio="xMidYMid meet" aria-label="${xmlEscape(
    asset.fileName,
  )}" />`
}

interface ImagePlacement {
  x: number
  y: number
  width: number
  height: number
}

function calculateImagePlacement(
  image: NonNullable<MindDocument["nodes"][string]["image"]>,
  layoutNode: LayoutNode,
): ImagePlacement {
  const horizontal = image.position === "left" || image.position === "right"
  const width = Math.min(
    horizontal ? layoutNode.width - 32 : layoutNode.width - 16,
    Math.max(48, image.width),
  )
  const height = width * 0.6
  const x =
    image.position === "right"
      ? layoutNode.position.x + layoutNode.width - width - 7
      : horizontal
        ? layoutNode.position.x + 7
        : layoutNode.position.x + (layoutNode.width - width) / 2
  const y =
    image.position === "bottom"
      ? layoutNode.position.y + layoutNode.height - height - 5
      : image.position === "top"
        ? layoutNode.position.y + 5
        : layoutNode.position.y + (layoutNode.height - height) / 2
  return { x, y, width, height }
}

function calculateTextBounds(
  layoutNode: LayoutNode,
  image: MindDocument["nodes"][string]["image"],
  placement: ImagePlacement | undefined,
): { x: number; y: number; width: number; height: number } {
  const bounds = {
    x: layoutNode.position.x + 7,
    y: layoutNode.position.y + 5,
    width: layoutNode.width - 14,
    height: layoutNode.height - 10,
  }
  if (!image || !placement) {
    return bounds
  }
  const gap = 7
  switch (image.position) {
    case "top":
      return {
        ...bounds,
        y: placement.y + placement.height + gap,
        height: Math.max(16, bounds.y + bounds.height - placement.y - placement.height - gap),
      }
    case "bottom":
      return {
        ...bounds,
        height: Math.max(16, placement.y - gap - bounds.y),
      }
    case "left":
      return {
        ...bounds,
        x: placement.x + placement.width + gap,
        width: Math.max(16, bounds.x + bounds.width - placement.x - placement.width - gap),
      }
    case "right":
      return {
        ...bounds,
        width: Math.max(16, placement.x - gap - bounds.x),
      }
  }
}

async function rasterizeSvgToPng(
  svg: string,
  width: number,
  height: number,
  scale: number,
): Promise<Uint8Array> {
  const image = await loadSvgImage(svg)
  const safeScale = Math.min(
    Math.max(scale, 0.25),
    MAX_RASTER_SIDE / Math.max(width, height),
  )
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width * safeScale))
  canvas.height = Math.max(1, Math.round(height * safeScale))
  const context = canvas.getContext("2d")
  if (!context) {
    throw new Error("当前环境不支持画布导出。")
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Uint8Array(await (await canvasBlob(canvas, "image/png")).arrayBuffer())
}

async function rasterizeSvgToJpegPages(
  svg: string,
  width: number,
  height: number,
  mode: PdfPageMode,
): Promise<RasterizedPdfPage[]> {
  const image = await loadSvgImage(svg)
  const tiles =
    mode === "single-page"
      ? [{ x: 0, y: 0, width, height }]
      : createTiles(width, height)
  const pages: RasterizedPdfPage[] = []
  for (const tile of tiles) {
    const scale = Math.min(
      1,
      MAX_RASTER_SIDE / Math.max(tile.width, tile.height),
    )
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(tile.width * scale))
    canvas.height = Math.max(1, Math.round(tile.height * scale))
    const context = canvas.getContext("2d")
    if (!context) {
      throw new Error("当前环境不支持 PDF 导出。")
    }
    context.fillStyle = "#ffffff"
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(
      image,
      tile.x,
      tile.y,
      tile.width,
      tile.height,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    const jpeg = new Uint8Array(
      await (
        await canvasBlob(canvas, "image/jpeg", 0.92)
      ).arrayBuffer(),
    )
    pages.push({ jpeg, width: canvas.width, height: canvas.height })
  }
  return pages
}

function createTiles(width: number, height: number) {
  const tiles: Array<{ x: number; y: number; width: number; height: number }> =
    []
  for (let y = 0; y < height; y += PDF_TILE_HEIGHT) {
    for (let x = 0; x < width; x += PDF_TILE_WIDTH) {
      tiles.push({
        x,
        y,
        width: Math.min(PDF_TILE_WIDTH, width - x),
        height: Math.min(PDF_TILE_HEIGHT, height - y),
      })
    }
  }
  return tiles
}

async function loadSvgImage(svg: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
  )
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error("SVG 无法载入。"))
      image.src = url
    })
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

function canvasBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("画布编码失败。")),
      type,
      quality,
    )
  })
}

function buildJpegPdf(pages: RasterizedPdfPage[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error("PDF 没有可写入的页面。")
  }
  const encoder = new TextEncoder()
  const objectCount = 2 + pages.length * 3
  const chunks: Uint8Array[] = []
  const offsets = new Array<number>(objectCount + 1).fill(0)
  let length = 0
  const append = (chunk: string | Uint8Array) => {
    const bytes = typeof chunk === "string" ? encoder.encode(chunk) : chunk
    chunks.push(bytes)
    length += bytes.length
  }
  const addObject = (
    id: number,
    body: Array<string | Uint8Array>,
  ) => {
    offsets[id] = length
    append(`${id} 0 obj\n`)
    for (const chunk of body) {
      append(chunk)
    }
    append("\nendobj\n")
  }

  append("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n")
  addObject(1, ["<< /Type /Catalog /Pages 2 0 R >>"])
  const pageIds = pages.map((_, index) => 3 + index * 3)
  addObject(2, [
    `<< /Type /Pages /Count ${pages.length} /Kids [${pageIds
      .map((id) => `${id} 0 R`)
      .join(" ")}] >>`,
  ])
  pages.forEach((page, index) => {
    const pageId = 3 + index * 3
    const contentId = pageId + 1
    const imageId = pageId + 2
    const pageWidth = Math.max(1, page.width * 0.75)
    const pageHeight = Math.max(1, page.height * 0.75)
    addObject(pageId, [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im${index} ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    ])
    const commands = `q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Im${index} Do\nQ`
    addObject(contentId, [
      `<< /Length ${encoder.encode(commands).length} >>\nstream\n${commands}\nendstream`,
    ])
    addObject(imageId, [
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
      page.jpeg,
      "\nendstream",
    ])
  })
  const xrefOffset = length
  append(`xref\n0 ${objectCount + 1}\n`)
  append("0000000000 65535 f \n")
  for (let id = 1; id <= objectCount; id += 1) {
    append(`${offsets[id].toString().padStart(10, "0")} 00000 n \n`)
  }
  append(
    `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  )
  const output = new Uint8Array(length)
  let position = 0
  for (const chunk of chunks) {
    output.set(chunk, position)
    position += chunk.length
  }
  return output
}
