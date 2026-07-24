import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
  createMindDocument,
  createMindNode,
} from "../../src/domain/document/factory"
import type { LayoutResult } from "../../src/features/layout/types"
import { createHtmlExport } from "../../src/export/html/model"

describe("offline HTML fixture", () => {
  it("can materialize a file URL package without network resources", async () => {
    const document = createMindDocument({
      documentId: "offline-doc",
      rootId: "root",
      title: "离线 发布计划",
    })
    document.nodes.root.text.plainText = "发布计划"
    document.nodes.root.notesMarkdown = "这是离线备注。"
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
      text: "搜索目标",
    })
    document.nodes.child.folded = true
    document.nodes.grandchild = createMindNode({
      id: "grandchild",
      parentId: "child",
      text: "折叠内容",
    })
    const layout: LayoutResult = {
      nodes: {
        root: {
          id: "root",
          position: { x: 0, y: 80 },
          width: 160,
          height: 50,
        },
        child: {
          id: "child",
          position: { x: 280, y: 40 },
          width: 150,
          height: 46,
        },
        grandchild: {
          id: "grandchild",
          position: { x: 540, y: 40 },
          width: 150,
          height: 46,
        },
      },
      edges: [
        { id: "root-child", source: "root", target: "child" },
        {
          id: "child-grandchild",
          source: "child",
          target: "grandchild",
        },
      ],
    }
    const result = createHtmlExport(document, layout, {})
    const outputDirectory = process.env.XXMIND_OFFLINE_DIR
    if (outputDirectory) {
      for (const file of result.files) {
        const outputPath = join(outputDirectory, file.path)
        await mkdir(join(outputPath, ".."), { recursive: true })
        await writeFile(outputPath, file.bytes)
      }
    }

    const index = result.files.find((file) => file.path === "index.html")
    expect(index).toBeDefined()
    expect(result.files.every((file) => !file.path.startsWith("/"))).toBe(
      true,
    )
  })
})
