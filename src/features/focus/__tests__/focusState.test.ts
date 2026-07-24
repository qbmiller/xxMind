import { describe, expect, it } from "vitest"
import {
  createMindDocument,
  createMindNode,
} from "../../../domain/document/factory"
import {
  createFocusState,
  createFocusedDocument,
  foldSubtree,
  setExpandedDepth,
  setFocusNodeFolded,
} from "../focusState"

function createFocusDocument() {
  const document = createMindDocument({
    documentId: "doc-1",
    rootId: "root-1",
  })
  document.nodes.branch = createMindNode({
    id: "branch",
    parentId: "root-1",
    text: "分支",
  })
  document.nodes.detail = createMindNode({
    id: "detail",
    parentId: "branch",
    text: "细节",
  })
  document.nodes.deep = createMindNode({
    id: "deep",
    parentId: "detail",
    text: "更深一层",
  })
  document.nodes.other = createMindNode({
    id: "other",
    parentId: "root-1",
    order: 1,
    text: "其他分支",
  })
  document.nodes.branch.folded = true
  document.nodes.detail.folded = false
  return document
}

describe("focus state", () => {
  it("shows only the selected branch and keeps the source document unchanged", () => {
    const document = createFocusDocument()
    const state = createFocusState(document, "branch")

    const focused = createFocusedDocument(document, state)

    expect(Object.keys(focused.nodes).sort()).toEqual([
      "branch",
      "deep",
      "detail",
    ])
    expect(focused.nodes.branch.parentId).toBeNull()
    expect(focused.nodes.branch.folded).toBe(false)
    expect(document.nodes.branch.folded).toBe(true)
  })

  it("supports current-node, subtree, and depth expansion controls", () => {
    const document = createFocusDocument()
    const initial = createFocusState(document, "branch")
    const currentExpanded = setFocusNodeFolded(initial, "branch", false)
    const subtreeFolded = foldSubtree(document, currentExpanded, "branch", true)
    const depthExpanded = setExpandedDepth(
      document,
      subtreeFolded,
      "branch",
      2,
    )

    expect(depthExpanded.foldedByNodeId).toMatchObject({
      branch: false,
      detail: false,
      deep: true,
    })
  })

  it("restores the previous fold state after leaving focus", () => {
    const document = createFocusDocument()
    const state = foldSubtree(
      document,
      createFocusState(document, "branch"),
      "branch",
      false,
    )

    expect(createFocusedDocument(document, state).nodes.branch.folded).toBe(
      false,
    )
    expect(createFocusedDocument(document, null).nodes.branch.folded).toBe(
      true,
    )
  })
})
