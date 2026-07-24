import { describe, expect, it } from "vitest"
import { createMindDocument, createMindNode } from "../factory"
import { validateDocumentInvariants } from "../invariants"

describe("document invariants", () => {
  it("accepts a valid ordered hierarchy", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      order: 0,
      text: "子节点",
    })

    expect(validateDocumentInvariants(document)).toEqual([])
  })

  it("reports missing parents and cycles", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.orphan = createMindNode({
      id: "orphan",
      parentId: "missing",
      text: "孤立节点",
    })
    document.nodes.a = createMindNode({
      id: "a",
      parentId: "b",
      text: "A",
    })
    document.nodes.b = createMindNode({
      id: "b",
      parentId: "a",
      text: "B",
    })

    expect(validateDocumentInvariants(document)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "missing-parent",
          nodeId: "orphan",
        }),
        expect.objectContaining({
          code: "hierarchy-cycle",
        }),
      ]),
    )
  })

  it("reports invalid relation and asset references", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes["root-1"].image = {
      assetId: "missing-image",
      position: "top",
      width: 100,
    }
    document.associations.push({
      id: "association-1",
      sourceNodeId: "root-1",
      targetNodeId: "missing-target",
      label: "",
      style: {},
    })
    document.summaries.push({
      id: "summary-1",
      memberNodeIds: ["root-1", "missing-member"],
      summaryNodeId: "missing-summary",
      direction: "right",
      style: {},
    })

    expect(validateDocumentInvariants(document)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "missing-asset" }),
        expect.objectContaining({ code: "missing-association-node" }),
        expect.objectContaining({ code: "missing-summary-node" }),
      ]),
    )
  })

  it("rejects a branch direction on a nested node", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
    })
    document.nodes.grandchild = createMindNode({
      id: "grandchild",
      parentId: "child",
      branchDirection: "right",
    })

    expect(validateDocumentInvariants(document)).toContainEqual(
      expect.objectContaining({
        code: "invalid-branch-direction",
        nodeId: "grandchild",
      }),
    )
  })
})
