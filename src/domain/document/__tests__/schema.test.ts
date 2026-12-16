import { describe, expect, it } from "vitest"
import { createMindDocument, createMindNode } from "../factory"
import { parseMindDocument } from "../schema"

describe("mind document schema", () => {
  it("creates a versioned document with one root topic", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
      title: "项目规划",
    })

    expect(parseMindDocument(document)).toMatchObject({
      schemaVersion: 1,
      id: "doc-1",
      title: "项目规划",
      roots: [
        {
          nodeId: "root-1",
          position: { x: 0, y: 0 },
          layout: "right",
        },
      ],
    })
    expect(document.nodes["root-1"]?.text.plainText).toBe("中心主题")
    expect(document.theme.nodeStyle.shape).toBe("rounded-rectangle")
  })

  it("accepts multiple roots with independent positions and layouts", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes["root-2"] = createMindNode({
      id: "root-2",
      text: "第二主题",
    })
    document.roots.push({
      nodeId: "root-2",
      position: { x: 840, y: 260 },
      layout: "right",
    })

    const parsed = parseMindDocument(document)

    expect(parsed.roots).toEqual([
      {
        nodeId: "root-1",
        position: { x: 0, y: 0 },
        layout: "right",
      },
      {
        nodeId: "root-2",
        position: { x: 840, y: 260 },
        layout: "right",
      },
    ])
  })

  it("preserves an explicit direction on a root branch", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      branchDirection: "left",
    })

    expect(parseMindDocument(document).nodes.child.branchDirection).toBe("left")
  })

  it("accepts summaries that reference arbitrary nodes", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes["root-2"] = createMindNode({
      id: "root-2",
      text: "第二主题",
    })
    document.nodes.summary = createMindNode({
      id: "summary",
      text: "人工总结",
    })
    document.roots.push({
      nodeId: "root-2",
      position: { x: 400, y: 0 },
      layout: "left",
    })
    document.roots.push({
      nodeId: "summary",
      position: { x: 200, y: 300 },
      layout: "right",
    })
    document.summaries.push({
      id: "summary-relation",
      memberNodeIds: ["root-1", "root-2"],
      summaryNodeId: "summary",
      direction: "bottom",
      style: {},
    })

    expect(parseMindDocument(document).summaries[0]).toMatchObject({
      memberNodeIds: ["root-1", "root-2"],
      summaryNodeId: "summary",
    })
  })

  it("rejects unsupported future schema versions", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })

    expect(() =>
      parseMindDocument({
        ...document,
        schemaVersion: 99,
      }),
    ).toThrow(/unsupported document schema version: 99/i)
  })
})
