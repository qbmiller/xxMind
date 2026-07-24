import { describe, expect, it } from "vitest"
import { createMindDocument, createMindNode } from "../../../domain/document/factory"
import {
  createClipboardBundle,
  parseClipboardContent,
  parseIndentedText,
  parseStructuredClipboard,
} from "../clipboard"

describe("xxMind clipboard", () => {
  it("copies a selected subtree as structured data, Markdown and text", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      text: "需求",
    })
    document.nodes.story = createMindNode({
      id: "story",
      parentId: "child",
      text: "用户故事",
    })

    const bundle = createClipboardBundle(document, ["root-1"])

    expect(bundle.markdown).toBe("- 中心主题\n  - 需求\n    - 用户故事")
    expect(bundle.plainText).toBe("中心主题\n  需求\n    用户故事")
    expect(JSON.parse(bundle.structured)).toMatchObject({
      version: 1,
      roots: ["root-1"],
      nodes: {
        child: { parentId: "root-1" },
        story: { parentId: "child" },
      },
    })
  })

  it("turns indented text into a new hierarchy beneath the target", () => {
    const ids = ["paste-1", "paste-2", "paste-3", "paste-4"]

    const nodes = parseIndentedText(
      "产品\n  需求\n    用户故事\n  发布",
      "root-1",
      () => ids.shift() ?? "unexpected",
    )

    expect(nodes.map(({ id, parentId, order, text }) => ({
      id,
      parentId,
      order,
      text: text.plainText,
    }))).toEqual([
      { id: "paste-1", parentId: "root-1", order: 0, text: "产品" },
      { id: "paste-2", parentId: "paste-1", order: 0, text: "需求" },
      { id: "paste-3", parentId: "paste-2", order: 0, text: "用户故事" },
      { id: "paste-4", parentId: "paste-1", order: 1, text: "发布" },
    ])
  })

  it("regenerates IDs when structured xxMind data is pasted", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      text: "需求",
    })
    const bundle = createClipboardBundle(document, ["root-1"])
    const ids = ["copy-root", "copy-child"]

    const pasted = parseStructuredClipboard(
      bundle.structured,
      "target",
      () => ids.shift() ?? "unexpected",
    )

    expect(pasted.nodes.map((node) => ({
      id: node.id,
      parentId: node.parentId,
      text: node.text.plainText,
    }))).toEqual([
      { id: "copy-root", parentId: "target", text: "中心主题" },
      { id: "copy-child", parentId: "copy-root", text: "需求" },
    ])
  })

  it("prefers structured content and falls back to Markdown", () => {
    const source = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    const structured = createClipboardBundle(source, ["root-1"]).structured

    const preferred = parseClipboardContent(
      { structured, markdown: "- Markdown 标题", plainText: "纯文本标题" },
      "target",
      () => "structured-copy",
    )
    const fallback = parseClipboardContent(
      { markdown: "- Markdown 标题", plainText: "纯文本标题" },
      "target",
      () => "markdown-copy",
    )

    expect(preferred.nodes[0].text.plainText).toBe("中心主题")
    expect(fallback.nodes[0].text.plainText).toBe("Markdown 标题")
  })
})
