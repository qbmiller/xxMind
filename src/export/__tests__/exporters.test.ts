import { describe, expect, it } from "vitest"
import {
  createMindDocument,
  createMindNode,
} from "../../domain/document/factory"
import type { MindDocument } from "../../domain/document/types"
import { freemindImporter } from "../../import/freemind/freemindImporter"
import { markdownImporter } from "../../import/markdown/markdownImporter"
import { opmlImporter } from "../../import/opml/opmlImporter"
import { freemindExporter } from "../freemindExporter"
import { markdownExporter } from "../markdownExporter"
import { assetExportLocation, primaryHref } from "../model"
import { opmlExporter } from "../opmlExporter"

function exportDocument(): MindDocument {
  const document = createMindDocument({
    documentId: "export-doc",
    rootId: "root",
    title: "发布 & 计划",
  })
  document.nodes.root.text.plainText = "发布 <计划>"
  document.nodes.root.text.marks = [
    {
      from: 0,
      to: 7,
      bold: true,
      href: "https://example.com/release",
    },
  ]
  document.nodes.root.notesMarkdown = "根备注 **重点**"
  document.nodes.root.folded = true
  document.nodes.root.style = {
    color: "#334455",
    backgroundColor: "#f4f5f6",
    fontFamily: "Helvetica",
    fontSize: 14,
    fontWeight: 700,
  }
  document.nodes.child = createMindNode({
    id: "child",
    parentId: "root",
    text: "核对 & <清单>",
  })
  document.nodes.child.image = {
    assetId: "asset-1",
    position: "top",
    width: 180,
  }
  document.assets["asset-1"] = {
    id: "asset-1",
    mediaType: "image/png",
    fileName: "发布 图.png",
    byteLength: 3,
    sha256: "abc",
  }
  document.nodes.second = createMindNode({
    id: "second",
    text: "第二根主题",
  })
  document.roots.push({
    nodeId: "second",
    position: { x: 500, y: 0 },
    layout: "right",
  })
  document.associations.push({
    id: "association",
    sourceNodeId: "root",
    targetNodeId: "child",
    label: "依赖",
    style: { endArrow: "arrow", color: "#ff0000" },
  })
  document.summaries.push({
    id: "summary",
    memberNodeIds: ["child"],
    summaryNodeId: "second",
    direction: "right",
    style: {},
  })
  return document
}

describe("structured exporters", () => {
  it("round-trips Markdown hierarchy, notes, links, and image references", async () => {
    const result = await markdownExporter.export({
      document: exportDocument(),
      assets: { "asset-1": new Uint8Array([1, 2, 3]) },
    })

    expect(result.content).toContain("# [**发布 \\<计划\\>**]")
    expect(result.content).toContain(
      "![发布 图\\.png](assets/asset-1/%E5%8F%91%E5%B8%83%20%E5%9B%BE.png)",
    )
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "relations-degraded" }),
        expect.objectContaining({ code: "summaries-degraded" }),
      ]),
    )
    expect(result.attachments).toEqual([
      {
        path: "assets/asset-1/发布 图.png",
        bytes: new Uint8Array([1, 2, 3]),
      },
    ])

    const imported = await markdownImporter.import({
      fileName: "export.md",
      text: result.content,
    })
    expect(imported.document.roots).toHaveLength(2)
    expect(
      Object.values(imported.document.nodes).some(
        (node) =>
          node.parentId !== null &&
          node.text.plainText === "核对 & <清单>",
      ),
    ).toBe(true)
  })

  it("round-trips OPML with escaped XML and explicit degradation warnings", async () => {
    const result = await opmlExporter.export({
      document: exportDocument(),
    })

    expect(result.content).toContain("发布 &amp; 计划")
    expect(result.content).toContain("核对 &amp; &lt;清单&gt;")
    expect(result.content).toContain("isOpen=\"false\"")
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "images-degraded" }),
        expect.objectContaining({ code: "relations-degraded" }),
        expect.objectContaining({ code: "styles-degraded" }),
      ]),
    )

    const imported = await opmlImporter.import({
      fileName: "export.opml",
      text: result.content,
    })
    expect(imported.document.title).toBe("发布 & 计划")
    expect(imported.document.roots).toHaveLength(2)
    expect(
      Object.values(imported.document.nodes).some(
        (node) => node.text.plainText === "核对 & <清单>",
      ),
    ).toBe(true)
  })

  it("round-trips FreeMind nodes, styles, images, and associations", async () => {
    const result = await freemindExporter.export({
      document: exportDocument(),
      assets: { "asset-1": new Uint8Array([1, 2, 3]) },
    })

    expect(result.content).toContain('TEXT="发布 &lt;计划&gt;"')
    expect(result.content).toContain(
      'URI="assets/asset-1/%E5%8F%91%E5%B8%83%20%E5%9B%BE.png"',
    )
    expect(result.content).toContain('DESTINATION="child"')
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "multiple-roots-degraded" }),
        expect.objectContaining({ code: "summaries-degraded" }),
        expect.objectContaining({ code: "relation-style-degraded" }),
      ]),
    )

    const imported = await freemindImporter.import({
      fileName: "export.mm",
      text: result.content,
    })
    expect(result.content).toContain('ID="xxmind-export-root"')
    expect(imported.document.roots).toHaveLength(1)
    expect(imported.document.associations).toHaveLength(1)
    expect(
      Object.values(imported.document.nodes).find(
        (node) => node.text.plainText === "发布 <计划>",
      ),
    ).toMatchObject({
      folded: true,
      style: {
        color: "#334455",
        backgroundColor: "#f4f5f6",
        fontFamily: "Helvetica",
        fontSize: 14,
        fontWeight: 700,
      },
    })
  })

  it("keeps heading depth beyond six through nested lists", async () => {
    const document = createMindDocument({
      documentId: "deep-export",
      rootId: "root",
      title: "深层导图",
    })
    let parentId = "root"
    for (let depth = 2; depth <= 8; depth += 1) {
      const id = `node-${depth}`
      document.nodes[id] = createMindNode({
        id,
        parentId,
        text: `第 ${depth} 层`,
      })
      parentId = id
    }

    const result = await markdownExporter.export({ document })
    const imported = await markdownImporter.import({
      fileName: "deep.md",
      text: result.content,
    })
    const depthSeven = Object.values(imported.document.nodes).find(
      (node) => node.text.plainText === "第 7 层",
    )
    const depthEight = Object.values(imported.document.nodes).find(
      (node) => node.text.plainText === "第 8 层",
    )

    expect(depthSeven).toBeDefined()
    expect(depthEight?.parentId).toBe(depthSeven?.id)
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "depth-as-list" }),
      ]),
    )
  })

  it("finds a whole-node link even when another full-range mark comes first", () => {
    const document = exportDocument()
    const length = document.nodes.root.text.plainText.length
    document.nodes.root.text.marks = [
      { from: 0, to: length, bold: true },
      { from: 0, to: length, href: "https://example.com/ordered" },
    ]

    expect(primaryHref(document.nodes.root)).toBe(
      "https://example.com/ordered",
    )
  })

  it("does not emit broken image references when local bytes are missing", async () => {
    const result = await markdownExporter.export({
      document: exportDocument(),
    })

    expect(result.content).not.toContain("assets/asset-1")
    expect(result.attachments).toEqual([])
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "missing-asset" }),
      ]),
    )
  })

  it("reports metadata and unsupported text mark degradation", async () => {
    const document = exportDocument()
    document.nodes.child.tags = ["发布"]
    document.nodes.child.task = { completed: false }
    document.nodes.child.text.marks = [
      { from: 0, to: 2, underline: true },
    ]

    const markdown = await markdownExporter.export({ document })
    const opml = await opmlExporter.export({ document })
    const freemind = await freemindExporter.export({ document })

    for (const result of [markdown, opml, freemind]) {
      expect(result.warnings).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: "metadata-degraded" }),
          expect.objectContaining({ code: "text-marks-degraded" }),
        ]),
      )
    }
  })

  it("keeps unsafe asset identifiers in distinct safe path segments", () => {
    const slash = assetExportLocation("../asset", "../图.png")
    const percent = assetExportLocation("..%2fasset", "..%2f图.png")

    expect(slash.path).not.toContain("/../")
    expect(slash.path).not.toBe(percent.path)
    expect(slash.url).toContain("%252f")
  })
})
