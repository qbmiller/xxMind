import { describe, expect, it } from "vitest"
import { createMindDocument, createMindNode } from "../../../domain/document/factory"
import {
  resolveBranchEdgeType,
  resolveNodeStyle,
} from "../styleResolver"

describe("node style resolution", () => {
  it("resolves defaults, theme, branch and local overrides in order", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.theme.nodeStyle = {
      color: "#425466",
      branchColor: "#3aa0c8",
      fontSize: 13,
    }
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
    })
    document.nodes.child.style = {
      color: "#c33b4a",
      fontWeight: 700,
    }

    const resolved = resolveNodeStyle(document, "child", {
      backgroundColor: "#f7f1dd",
      fontSize: 15,
    })

    expect(resolved).toMatchObject({
      shape: "rounded-rectangle",
      fontFamily: "system-ui",
      color: "#c33b4a",
      backgroundColor: "#f7f1dd",
      branchColor: "#3aa0c8",
      fontSize: 15,
      fontWeight: 700,
    })
  })

  it("keeps local overrides when the document theme changes", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes["root-1"].style = { color: "#bd3348" }
    document.theme.rootStyle = {
      color: "#183153",
      backgroundColor: "#f8fafc",
    }

    const first = resolveNodeStyle(document, "root-1")
    document.theme.rootStyle = {
      color: "#f3efe8",
      backgroundColor: "#2f3338",
    }
    const second = resolveNodeStyle(document, "root-1")

    expect(first.color).toBe("#bd3348")
    expect(second).toMatchObject({
      color: "#bd3348",
      backgroundColor: "#2f3338",
    })
  })

  it("maps branch styles to distinct edge renderers", () => {
    expect(resolveBranchEdgeType("curve")).toBe("default")
    expect(resolveBranchEdgeType("elbow")).toBe("smoothstep")
    expect(resolveBranchEdgeType("straight")).toBe("straight")
  })
})
