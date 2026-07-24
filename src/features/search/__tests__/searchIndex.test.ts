import { describe, expect, it } from "vitest"
import {
  createMindDocument,
  createMindNode,
} from "../../../domain/document/factory"
import {
  DocumentSearchIndex,
  expandAncestorsForResult,
  replaceSearchText,
} from "../searchIndex"

function createSearchDocument() {
  const document = createMindDocument({
    documentId: "doc-1",
    rootId: "root-1",
    title: "产品路线图",
  })
  document.nodes["root-1"].text = {
    plainText: "产品入口",
    marks: [
      {
        from: 0,
        to: 4,
        href: "https://example.com/roadmap",
      },
    ],
  }
  document.nodes.branch = createMindNode({
    id: "branch",
    parentId: "root-1",
    text: "交付计划",
  })
  document.nodes.branch.folded = true
  document.nodes.detail = createMindNode({
    id: "detail",
    parentId: "branch",
    text: "发布检查",
  })
  document.nodes.detail.notesMarkdown = "请核对 **发布清单** 和回滚步骤"
  document.nodes.detail.tags = ["上线", "重要"]
  document.nodes.detail.task = { completed: false }
  document.nodes.done = createMindNode({
    id: "done",
    parentId: "root-1",
    order: 1,
    text: "复盘",
  })
  document.nodes.done.task = { completed: true }
  document.nodes.summary = createMindNode({
    id: "summary",
    text: "阶段结论",
  })
  document.roots.push({
    nodeId: "summary",
    position: { x: 480, y: 120 },
    layout: "right",
  })
  document.summaries.push({
    id: "summary-1",
    memberNodeIds: ["branch", "detail"],
    summaryNodeId: "summary",
    direction: "right",
    style: {},
  })
  return document
}

describe("DocumentSearchIndex", () => {
  it.each([
    ["产品入口", "root-1", "title"],
    ["example.com/roadmap", "root-1", "link"],
    ["发布清单", "detail", "note"],
    ["阶段结论", "summary", "summary"],
    ["重要", "detail", "tag"],
    ["未完成", "detail", "task"],
    ["已完成", "done", "task"],
  ] as const)("finds %s in the expected field", (query, nodeId, field) => {
    const index = new DocumentSearchIndex(createSearchDocument())

    expect(index.search({ query })).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ nodeId, field }),
      ]),
    )
  })

  it("filters by tag and task state without excluding folded descendants", () => {
    const index = new DocumentSearchIndex(createSearchDocument())

    expect(
      index.search({
        query: "",
        tag: "上线",
        taskState: "incomplete",
      }),
    ).toEqual([
      expect.objectContaining({
        nodeId: "detail",
        field: "filter",
      }),
    ])
  })

  it("updates only changed entries after a document command", () => {
    const document = createSearchDocument()
    const index = new DocumentSearchIndex(document)
    const changed = structuredClone(document)
    changed.nodes.detail.notesMarkdown = "新的验收记录"

    expect(index.update(changed)).toEqual({
      updatedNodeIds: ["detail"],
      removedNodeIds: [],
    })
    expect(index.search({ query: "发布清单" })).toEqual([])
    expect(index.search({ query: "验收记录" })[0]).toMatchObject({
      nodeId: "detail",
      field: "note",
    })
  })

  it("replaces title, Markdown note, summary text, and link targets", () => {
    const document = createSearchDocument()

    const replaced = replaceSearchText(document, "发布", "上线")
    const replacedLink = replaceSearchText(
      replaced,
      "example.com",
      "example.org",
    )

    expect(replaced.nodes.detail.text.plainText).toBe("上线检查")
    expect(replaced.nodes.detail.notesMarkdown).toContain("上线清单")
    expect(replaced.nodes.summary.text.plainText).toBe("阶段结论")
    expect(replacedLink.nodes["root-1"].text.marks[0].href).toBe(
      "https://example.org/roadmap",
    )
  })

  it("expands every folded ancestor without changing unrelated folds", () => {
    const document = createSearchDocument()
    document.nodes.done.folded = true

    const expanded = expandAncestorsForResult(document, "detail")

    expect(expanded.nodes.branch.folded).toBe(false)
    expect(expanded.nodes.done.folded).toBe(true)
    expect(document.nodes.branch.folded).toBe(true)
  })
})
