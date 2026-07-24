import { describe, expect, it } from "vitest"
import {
  createMindDocument,
  createMindNode,
} from "../../domain/document/factory"
import type { LayoutResult } from "../../features/layout/types"
import { layoutMindDocument } from "../../features/layout/elkAdapter"
import {
  createHtmlExport,
  createHtmlViewerModel,
  expandedDocumentForHtmlExport,
} from "../html/model"

describe("offline HTML export", () => {
  it("creates a self-contained local viewer package with encoded asset URLs", () => {
    const document = createMindDocument({
      documentId: "html-doc",
      rootId: "root",
      title: "发布 计划",
    })
    document.nodes.root.text.plainText = "发布计划"
    document.nodes.root.notesMarkdown = "离线备注"
    document.nodes.root.text.marks = [
      {
        from: 0,
        to: 4,
        href: "https://example.com/release",
      },
    ]
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root",
      text: "子主题",
    })
    document.nodes.child.image = {
      assetId: "asset-id",
      position: "top",
      width: 180,
    }
    document.nodes.child.tags = ["发布", "核对"]
    document.nodes.child.task = { completed: false }
    document.assets["asset-id"] = {
      id: "asset-id",
      mediaType: "image/png",
      fileName: "流程 图.png",
      byteLength: 3,
      sha256: "asset-id",
    }
    document.associations.push({
      id: "association",
      sourceNodeId: "root",
      targetNodeId: "child",
      label: "",
      style: { color: "#7654aa" },
    })
    document.summaries.push({
      id: "summary",
      memberNodeIds: ["root"],
      summaryNodeId: "child",
      direction: "right",
      style: { dash: [2, 2] },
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
          position: { x: 260, y: 80 },
          width: 140,
          height: 44,
        },
      },
      edges: [{ id: "edge", source: "root", target: "child" }],
    }

    const model = createHtmlViewerModel(document, layout)
    expect(model.nodes.child.imageUrl).toBe(
      "assets/asset-id/%E6%B5%81%E7%A8%8B%20%E5%9B%BE.png",
    )
    expect(model.nodes.child.tags).toEqual(["发布", "核对"])
    expect(model.nodes.child.taskCompleted).toBe(false)
    expect(model.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "branch" }),
        expect.objectContaining({ kind: "association", color: "#7654aa" }),
      ]),
    )
    expect(model.summaries[0]).toEqual(
      expect.objectContaining({ id: "summary", dash: [2, 2] }),
    )

    const result = createHtmlExport(document, layout, {
      "asset-id": {
        path: "assets/asset-id.png",
        bytes: [1, 2, 3],
      },
    })
    const paths = result.files.map((file) => file.path)
    expect(paths).toEqual(
      expect.arrayContaining([
        "index.html",
        "viewer.css",
        "viewer.js",
        "data.js",
        "assets/asset-id/流程 图.png",
      ]),
    )
    const index = textFile(result, "index.html")
    const viewer = textFile(result, "viewer.js")
    expect(index).not.toMatch(/https?:\/\/|cdn|analytics/i)
    expect(index).toContain("./data.js")
    expect(viewer).toContain("wheel")
    expect(viewer).toContain("search")
    expect(viewer).toContain("fold")
    expect(viewer).toContain("summary-bracket")
    expect(viewer).toContain("taskCompleted")
    expect(viewer).not.toContain("fetch(")
  })

  it("serializes executable text safely outside the HTML document", () => {
    const document = createMindDocument({
      documentId: "safe-html",
      rootId: "root",
      title: "</script><script>alert(1)</script>",
    })
    const layout: LayoutResult = {
      nodes: {
        root: {
          id: "root",
          position: { x: 0, y: 0 },
          width: 160,
          height: 50,
        },
      },
      edges: [],
    }

    const result = createHtmlExport(document, layout, {})
    expect(textFile(result, "index.html")).not.toContain("alert(1)")
    expect(textFile(result, "data.js")).toContain("\\u003c/script")
  })

  it("lays out folded descendants so the viewer can expand them", async () => {
    const document = createMindDocument({
      documentId: "folded-html",
      rootId: "root",
      title: "折叠导图",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root",
      text: "折叠分支",
    })
    document.nodes.child.folded = true
    document.nodes.grandchild = createMindNode({
      id: "grandchild",
      parentId: "child",
      text: "隐藏主题",
    })

    const layout = await layoutMindDocument(
      expandedDocumentForHtmlExport(document),
    )
    const model = createHtmlViewerModel(document, layout)

    expect(model.nodes.grandchild).toBeDefined()
    expect(model.nodes.child.folded).toBe(true)
  })
})

function textFile(
  result: ReturnType<typeof createHtmlExport>,
  path: string,
): string {
  const file = result.files.find((candidate) => candidate.path === path)
  if (!file) {
    throw new Error(`Missing ${path}`)
  }
  return new TextDecoder().decode(file.bytes)
}
