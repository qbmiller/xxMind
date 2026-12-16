import { describe, expect, it, vi } from "vitest"
import {
  createMindDocument,
  createMindNode,
} from "../../domain/document/factory"
import type { LayoutResult } from "../../features/layout/types"
import {
  exportVisualDocument,
  type VisualExportDependencies,
} from "../visualExporter"

function setup() {
  const document = createMindDocument({
    documentId: "visual-doc",
    rootId: "root",
    title: "视觉导出",
  })
  document.nodes.root.text.plainText = "根主题"
  document.nodes.child = createMindNode({
    id: "child",
    parentId: "root",
    text: "选中节点",
  })
  document.nodes.other = createMindNode({
    id: "other",
    text: "另一个根",
  })
  document.roots.push({
    nodeId: "other",
    position: { x: 1600, y: 900 },
    layout: "right",
  })
  document.summaries.push({
    id: "summary",
    memberNodeIds: ["root", "child"],
    summaryNodeId: "other",
    direction: "right",
    style: { color: "#556677", dash: [3, 2] },
  })
  const layout: LayoutResult = {
    nodes: {
      root: {
        id: "root",
        position: { x: 0, y: 0 },
        width: 160,
        height: 50,
      },
      child: {
        id: "child",
        position: { x: 300, y: 80 },
        width: 140,
        height: 44,
      },
      other: {
        id: "other",
        position: { x: 1600, y: 900 },
        width: 180,
        height: 50,
      },
    },
    edges: [{ id: "edge", source: "root", target: "child" }],
  }
  return { document, layout }
}

describe("visual exports", () => {
  it("exports a transparent SVG for only the selected nodes", async () => {
    const { document, layout } = setup()
    const result = await exportVisualDocument(
      document,
      {
        format: "svg",
        scope: "selection",
        selectedNodeIds: ["child"],
        transparent: true,
      },
      {
        layoutDocument: vi.fn().mockResolvedValue(layout),
      },
    )

    expect(result.data).toContain("选中节点")
    expect(result.data).not.toContain("根主题")
    expect(result.data).not.toContain("另一个根")
    expect(result.data).not.toContain('class="canvas-background"')
    expect(result.width).toBeLessThan(300)
  })

  it("rasterizes the full SVG as a transparent PNG", async () => {
    const { document, layout } = setup()
    const rasterizePng = vi
      .fn()
      .mockResolvedValue(new Uint8Array([137, 80, 78, 71]))
    const result = await exportVisualDocument(
      document,
      {
        format: "png",
        scope: "canvas",
        transparent: true,
        scale: 2,
      },
      {
        layoutDocument: vi.fn().mockResolvedValue(layout),
        rasterizePng,
      },
    )

    expect(result.data).toEqual(new Uint8Array([137, 80, 78, 71]))
    expect(rasterizePng).toHaveBeenCalledWith(
      expect.not.stringContaining('class="canvas-background"'),
      expect.any(Number),
      expect.any(Number),
      2,
    )
  })

  it("draws user-authored summary brackets and connectors", async () => {
    const { document, layout } = setup()
    const result = await exportVisualDocument(
      document,
      { format: "svg", scope: "canvas" },
      { layoutDocument: vi.fn().mockResolvedValue(layout) },
    )

    expect(result.data).toContain('class="summary-bracket"')
    expect(result.data).toContain('class="summary-connector"')
    expect(result.data).toContain('stroke="#556677"')
    expect(result.data).toContain('stroke-dasharray="3 2"')
  })

  it("preserves branch routing, node shapes, images, and multiline labels in SVG", async () => {
    const { document, layout } = setup()
    document.nodes.root.text.plainText = "根\n主题"
    document.nodes.root.style.shape = "rounded-rectangle"
    document.nodes.child.style.branchStyle = "elbow"
    document.nodes.child.image = {
      assetId: "image",
      position: "right",
      width: 72,
    }
    document.assets.image = {
      id: "image",
      mediaType: "image/png",
      fileName: "image.png",
      byteLength: 3,
      sha256: "image",
    }

    const result = await exportVisualDocument(
      document,
      { format: "svg", scope: "canvas" },
      {
        layoutDocument: vi.fn().mockResolvedValue(layout),
        assetDataUrls: { image: "data:image/png;base64,AQID" },
      },
    )

    expect(result.data).toContain(" H ")
    expect(result.data).toContain('rx="7"')
    expect(result.data).toContain('width="72"')
    expect(result.data).toContain("<tspan")
  })

  it("supports single-page and paginated PDF output", async () => {
    const { document, layout } = setup()
    const dependencies: VisualExportDependencies = {
      layoutDocument: vi.fn().mockResolvedValue(layout),
      rasterizePdfPages: vi
        .fn()
        .mockImplementation(async (_svg, _width, _height, mode) =>
          Array.from(
            { length: mode === "paginated" ? 4 : 1 },
            () => ({
              jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
              width: 800,
              height: 600,
            }),
          ),
        ),
    }

    const single = await exportVisualDocument(
      document,
      {
        format: "pdf",
        scope: "canvas",
        pdfPageMode: "single-page",
      },
      dependencies,
    )
    const paginated = await exportVisualDocument(
      document,
      {
        format: "pdf",
        scope: "canvas",
        pdfPageMode: "paginated",
      },
      dependencies,
    )

    expect(new TextDecoder().decode(single.data as Uint8Array)).toMatch(
      /^%PDF-1\.4/,
    )
    expect(single.pageCount).toBe(1)
    expect(paginated.pageCount).toBe(4)
  })
})
