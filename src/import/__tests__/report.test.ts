import { describe, expect, it } from "vitest"
import {
  createMindDocument,
  createMindNode,
} from "../../domain/document/factory"
import {
  createImportFailureReport,
  createImportSuccessReport,
} from "../report"
import { ImportFailure } from "../types"

describe("import reports", () => {
  it("counts imported content and separates degraded and ignored features", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes["root-1"].notesMarkdown =
      "说明：[文档](https://example.com/docs)"
    document.nodes["root-1"].text.marks = [
      { from: 0, to: 2, href: "https://example.com" },
    ]
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      text: "子节点",
    })
    document.nodes.child.folded = true

    const report = createImportSuccessReport("FreeMind", {
      document,
      warnings: [
        {
          code: "style-degraded",
          kind: "degraded",
          message: "阴影样式已忽略",
        },
        {
          code: "script-ignored",
          kind: "ignored",
          message: "脚本内容未导入",
        },
      ],
    })

    expect(report.counts).toEqual({
      roots: 1,
      nodes: 2,
      notes: 1,
      links: 2,
      folded: 1,
    })
    expect(report.degraded).toHaveLength(1)
    expect(report.ignored).toHaveLength(1)
  })

  it("never exposes raw errors or stack traces in fatal reports", () => {
    const error = new ImportFailure(
      "malformed-input",
      "parse failed at /Users/private/source.mm\nError: secret stack",
      new Error("secret absolute path /Users/private/source.mm"),
    )

    expect(createImportFailureReport(error)).toEqual({
      status: "failure",
      code: "malformed-input",
      title: "无法导入文件",
      message: "文件结构无效，请检查文件后重试。",
    })
  })
})
