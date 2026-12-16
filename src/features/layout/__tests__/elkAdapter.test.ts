import { describe, expect, it } from "vitest"
import { createMindDocument, createMindNode } from "../../../domain/document/factory"
import type {
  LayoutDirection,
  MindDocument,
} from "../../../domain/document/types"
import {
  calculateNodeAutoWidth,
  layoutMindDocument,
} from "../elkAdapter"

function documentWithBranches(layout: LayoutDirection) {
  const document = createMindDocument({
    documentId: "doc-1",
    rootId: "root-1",
  })
  document.roots[0] = {
    nodeId: "root-1",
    position: { x: 320, y: 240 },
    layout,
  }
  for (const [order, id] of ["a", "b", "c", "d"].entries()) {
    document.nodes[id] = createMindNode({
      id,
      parentId: "root-1",
      order,
      text: id.toUpperCase(),
    })
  }
  return document
}

describe("ELK mind document layout", () => {
  it.each(["right", "balanced", "vertical-balanced"] as const)(
    "hides all branches when a %s root is folded",
    async (layout) => {
      const document = documentWithBranches(layout)
      document.nodes["root-1"].folded = true
      const result = await layoutMindDocument(document)
      expect(Object.keys(result.nodes)).toEqual(["root-1"])
      expect(result.edges).toEqual([])
    },
  )

  it("keeps an explicitly directed branch on its selected side", async () => {
    const document = documentWithBranches("balanced")
    document.nodes.a.branchDirection = "left"

    const result = await layoutMindDocument(document)
    const root = result.nodes["root-1"]
    const child = result.nodes.a
    expect(result.edges.find((edge) => edge.target === "a")?.direction).toBe("left")

    expect(child.position.x + child.width / 2).toBeLessThan(
      root.position.x + root.width / 2,
    )
  })

  it("places a single explicitly directed branch on the left", async () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.roots[0].layout = "balanced"
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      branchDirection: "left",
    })

    const result = await layoutMindDocument(document)

    expect(result.nodes.child.position.x).toBeLessThan(
      result.nodes["root-1"].position.x,
    )
  })

  it("keeps independent root positions", async () => {
    const document = documentWithBranches("right")
    document.nodes["root-2"] = createMindNode({
      id: "root-2",
      text: "第二根主题",
    })
    document.roots.push({
      nodeId: "root-2",
      position: { x: 900, y: 80 },
      layout: "left",
    })

    const result = await layoutMindDocument(document)

    expect(result.nodes["root-1"].position).toEqual({ x: 320, y: 240 })
    expect(result.nodes["root-2"].position).toEqual({ x: 900, y: 80 })
  })

  it.each([
    ["right", 1],
    ["left", -1],
  ] as const)("places %s branches on the expected side", async (layout, sign) => {
    const result = await layoutMindDocument(documentWithBranches(layout))
    const rootX = result.nodes["root-1"].position.x

    for (const childId of ["a", "b", "c", "d"]) {
      const delta = result.nodes[childId].position.x - rootX
      expect(Math.sign(delta)).toBe(sign)
    }
  })

  it("splits a balanced map across both sides", async () => {
    const result = await layoutMindDocument(documentWithBranches("balanced"))
    const rootX = result.nodes["root-1"].position.x
    const childXs = ["a", "b", "c", "d"].map(
      (id) => result.nodes[id].position.x,
    )

    expect(childXs.some((x) => x < rootX)).toBe(true)
    expect(childXs.some((x) => x > rootX)).toBe(true)
  })

  it("keeps explicit line breaks while auto-fitting a long title", async () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    const node = document.nodes["root-1"]
    node.text.plainText = "电缆(铝合金，石油装备+油矿)，化工，炭黑，微电子\n手动换行仍然保留"
    const autoWidth = calculateNodeAutoWidth(node, true)
    node.style = { width: autoWidth, wrapText: false }

    const result = await layoutMindDocument(document)

    expect(autoWidth).toBeGreaterThan(280)
    expect(result.nodes["root-1"].width).toBe(autoWidth)
    expect(result.nodes["root-1"].height).toBeGreaterThan(38)
  })

  it.each([
    ["down", 1],
    ["vertical-balanced", 0],
  ] as const)("lays out %s branches vertically", async (layout, sign) => {
    const result = await layoutMindDocument(documentWithBranches(layout))
    const rootY = result.nodes["root-1"].position.y
    const childYs = ["a", "b", "c", "d"].map(
      (id) => result.nodes[id].position.y,
    )

    if (sign === 1) {
      expect(childYs.every((y) => y > rootY)).toBe(true)
    } else {
      expect(childYs.some((y) => y < rootY)).toBe(true)
      expect(childYs.some((y) => y > rootY)).toBe(true)
    }
  })

  it("omits descendants of folded nodes", async () => {
    const document = documentWithBranches("right")
    document.nodes.a.folded = true
    document.nodes.a1 = createMindNode({
      id: "a1",
      parentId: "a",
      text: "隐藏节点",
    })

    const result = await layoutMindDocument(document)

    expect(result.nodes.a).toBeDefined()
    expect(result.nodes.a1).toBeUndefined()
  })

  it("returns tree edges only for visible nodes", async () => {
    const document: MindDocument = documentWithBranches("right")
    const result = await layoutMindDocument(document)

    expect(result.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: "root-1",
          target: "a",
        }),
      ]),
    )
  })

  it.each([
    ["top", 200, 130],
    ["bottom", 200, 130],
    ["left", 290, 110],
    ["right", 290, 110],
  ] as const)("reserves stable node bounds for a %s image", async (
    position,
    minimumWidth,
    minimumHeight,
  ) => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes["root-1"].image = {
      assetId: "asset-1",
      position,
      width: 180,
    }

    const result = await layoutMindDocument(document)

    expect(result.nodes["root-1"].width).toBeGreaterThanOrEqual(minimumWidth)
    expect(result.nodes["root-1"].height).toBeGreaterThanOrEqual(minimumHeight)
  })
})
