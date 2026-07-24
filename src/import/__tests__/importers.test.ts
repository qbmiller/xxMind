import { describe, expect, it } from "vitest"
import markdownFixture from "../fixtures/sample.md?raw"
import freemindFixture from "../fixtures/sample.mm?raw"
import opmlFixture from "../fixtures/sample.opml?raw"
import { freemindImporter } from "../freemind/freemindImporter"
import { markdownImporter } from "../markdown/markdownImporter"
import { opmlImporter } from "../opml/opmlImporter"

function nodeByText(
  document: Awaited<
    ReturnType<typeof markdownImporter.import>
  >["document"],
  text: string,
) {
  return Object.values(document.nodes).find(
    (node) => node.text.plainText === text,
  )
}

describe("Markdown importer", () => {
  it("maps headings, nested lists, notes, links, and ignored HTML", async () => {
    const { document, warnings } = await markdownImporter.import({
      fileName: "release.md",
      text: markdownFixture,
    })

    const root = nodeByText(document, "产品发布")
    const phase = nodeByText(document, "准备阶段")
    const checklist = nodeByText(document, "核对 发布清单")
    const review = nodeByText(document, "完成评审")
    const launch = nodeByText(document, "上线阶段")

    expect(document.roots).toHaveLength(1)
    expect(root?.notesMarkdown).toContain("发布导图的根备注")
    expect(phase?.parentId).toBe(root?.id)
    expect(checklist?.parentId).toBe(phase?.id)
    expect(review?.parentId).toBe(checklist?.id)
    expect(checklist?.text.marks).toEqual([
      expect.objectContaining({
        href: "https://example.com/checklist",
      }),
    ])
    expect(launch?.notesMarkdown).toContain("上线后的观察说明")
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "markdown-preserved",
          kind: "notice",
        }),
        expect.objectContaining({
          code: "html-ignored",
          kind: "ignored",
        }),
      ]),
    )
  })

  it("rejects empty Markdown without returning a partial document", async () => {
    await expect(
      markdownImporter.import({ fileName: "empty.md", text: " \n" }),
    ).rejects.toMatchObject({
      code: "empty-document",
    })
  })

  it("keeps Markdown text marks inside trimmed node text", async () => {
    const { document } = await markdownImporter.import({
      fileName: "spaced-link.md",
      text: "# [ root ](https://example.com)\n",
    })

    const root = nodeByText(document, "root")
    expect(root?.text.marks).toEqual([
      expect.objectContaining({
        from: 0,
        to: 4,
        href: "https://example.com/",
      }),
    ])
  })

  it("resolves reference-style links in Markdown node titles", async () => {
    const { document } = await markdownImporter.import({
      fileName: "reference.md",
      text: "# [发布文档][docs]\n\n[docs]: https://example.com/docs\n",
    })

    const root = nodeByText(document, "发布文档")
    expect(root?.text.marks).toEqual([
      expect.objectContaining({
        href: "https://example.com/docs",
      }),
    ])
  })

  it("keeps unsafe Markdown link text without creating a link mark", async () => {
    const { document, warnings } = await markdownImporter.import({
      fileName: "unsafe.md",
      text: "# [安全检查](javascript:alert(1))\n",
    })

    const root = nodeByText(document, "安全检查")
    expect(root?.text.marks).toEqual([])
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "unsafe-link-ignored",
          kind: "ignored",
        }),
      ]),
    )
  })

  it("sanitizes unsafe links in Markdown notes", async () => {
    const { document, warnings } = await markdownImporter.import({
      fileName: "unsafe-note.md",
      text: "# 安全检查\n\n保留[文字](javascript:alert(1))内容。\n",
    })

    const root = nodeByText(document, "安全检查")
    expect(root?.notesMarkdown).toBe("保留文字内容。")
    expect(root?.notesMarkdown).not.toContain("javascript:")
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "unsafe-link-ignored",
          kind: "ignored",
        }),
      ]),
    )
  })

  it("reports images and inline code styling that cannot be preserved", async () => {
    const { document, warnings } = await markdownImporter.import({
      fileName: "formatting.md",
      text: "# ![架构图](diagram.png) `发布命令`\n",
    })

    expect(nodeByText(document, "架构图 发布命令")).toBeDefined()
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "image-ignored",
          kind: "ignored",
        }),
        expect.objectContaining({
          code: "inline-code-degraded",
          kind: "degraded",
        }),
      ]),
    )
  })

  it("rejects excessively deep Markdown list hierarchies", async () => {
    const text = Array.from(
      { length: 257 },
      (_, depth) => `${"    ".repeat(depth)}- 层级 ${depth + 1}`,
    ).join("\n")

    await expect(
      markdownImporter.import({ fileName: "deep.md", text }),
    ).rejects.toMatchObject({
      code: "malformed-input",
    })
  })
})

describe("OPML importer", () => {
  it("preserves multiple roots, hierarchy, notes, links, and folds", async () => {
    const { document, warnings } = await opmlImporter.import({
      fileName: "release.opml",
      text: opmlFixture,
    })

    const prepare = nodeByText(document, "准备阶段")
    const checklist = nodeByText(document, "核对清单")

    expect(document.title).toBe("发布计划")
    expect(document.roots).toHaveLength(2)
    expect(prepare).toMatchObject({
      folded: true,
      notesMarkdown: "根备注",
    })
    expect(checklist?.parentId).toBe(prepare?.id)
    expect(prepare?.text.marks[0]?.href).toBe(
      "https://example.com/prepare",
    )
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "opml-preserved",
          kind: "notice",
        }),
        expect.objectContaining({
          code: "unknown-opml-attributes",
          kind: "ignored",
        }),
      ]),
    )
  })

  it("reports OPML attributes that are not preserved", async () => {
    const { warnings } = await opmlImporter.import({
      fileName: "metadata.opml",
      text: `
        <opml>
          <body>
            <outline
              text="元数据"
              created="2026-07-24"
              category="发布"
              type="link"
            />
          </body>
        </opml>
      `,
    })

    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "unknown-opml-attributes",
          kind: "ignored",
          message: expect.stringMatching(/created.*category.*type/),
        }),
      ]),
    )
  })

  it("sanitizes unsafe links in OPML notes", async () => {
    const { document, warnings } = await opmlImporter.import({
      fileName: "unsafe-note.opml",
      text: `
        <opml>
          <body>
            <outline
              text="安全检查"
              _note="保留[文字](javascript:alert(1))内容。"
            />
          </body>
        </opml>
      `,
    })

    const root = nodeByText(document, "安全检查")
    expect(root?.notesMarkdown).toBe("保留文字内容。")
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "unsafe-note-link-ignored",
          kind: "ignored",
        }),
      ]),
    )
  })

  it("rejects malformed and empty OPML", async () => {
    await expect(
      opmlImporter.import({
        fileName: "broken.opml",
        text: "<opml><body><outline text='broken'></body>",
      }),
    ).rejects.toMatchObject({
      code: "malformed-input",
    })
    await expect(
      opmlImporter.import({
        fileName: "empty.opml",
        text: "<opml><body /></opml>",
      }),
    ).rejects.toMatchObject({
      code: "empty-document",
    })
  })

  it("rejects excessively deep OPML hierarchies", async () => {
    const depth = 257
    const text = `<opml><body>${'<outline text="层级">'.repeat(
      depth,
    )}${"</outline>".repeat(depth)}</body></opml>`

    await expect(
      opmlImporter.import({ fileName: "deep.opml", text }),
    ).rejects.toMatchObject({
      code: "malformed-input",
    })
  })
})

describe("FreeMind importer", () => {
  it("preserves hierarchy, notes, links, folds, basic styles, and arrows", async () => {
    const { document, warnings } = await freemindImporter.import({
      fileName: "release.mm",
      text: freemindFixture,
    })

    const root = nodeByText(document, "发布计划")
    const child = nodeByText(document, "核对清单")

    expect(root).toMatchObject({
      folded: true,
      style: {
        shape: "rounded-rectangle",
        color: "#334455",
        backgroundColor: "#f4f5f6",
        fontFamily: "Helvetica",
        fontSize: 14,
        fontWeight: 700,
      },
    })
    expect(root?.notesMarkdown).toContain("根备注 **重点**")
    expect(root?.text.marks[0]?.href).toBe(
      "https://example.com/release",
    )
    expect(child?.parentId).toBe(root?.id)
    expect(document.associations).toEqual([
      expect.objectContaining({
        sourceNodeId: root?.id,
        targetNodeId: child?.id,
      }),
    ])
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "freemind-preserved",
          kind: "notice",
        }),
        expect.objectContaining({
          code: "unknown-freemind-data",
          kind: "ignored",
        }),
      ]),
    )
  })

  it("reports unpreserved metadata and degrades unknown node styles", async () => {
    const { warnings } = await freemindImporter.import({
      fileName: "metadata.mm",
      text: `
        <map>
          <node
            TEXT="元数据"
            POSITION="left"
            CREATED="1753372800000"
            MODIFIED="1753372800000"
            STYLE="cloud"
            COLOR="red"
            BACKGROUND_COLOR="transparent"
          >
            <font SIZE="500" />
            <edge COLOR="#ff0000" />
            <cloud COLOR="#00ff00" />
            <node ID="child" TEXT="子主题" />
            <arrowlink DESTINATION="child" COLOR="#ff0000" />
          </node>
        </map>
      `,
    })

    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "unknown-freemind-data",
          kind: "ignored",
        }),
        expect.objectContaining({
          code: "style-degraded",
          kind: "degraded",
        }),
        expect.objectContaining({
          code: "color-degraded",
          kind: "degraded",
        }),
        expect.objectContaining({
          code: "font-size-degraded",
          kind: "degraded",
        }),
        expect.objectContaining({
          code: "arrow-style-degraded",
          kind: "degraded",
        }),
        expect.objectContaining({
          code: "freemind-style-data-degraded",
          kind: "degraded",
        }),
      ]),
    )
  })

  it("rejects malformed and empty FreeMind maps", async () => {
    await expect(
      freemindImporter.import({
        fileName: "broken.mm",
        text: "<map><node TEXT='broken'></map>",
      }),
    ).rejects.toMatchObject({
      code: "malformed-input",
    })
    await expect(
      freemindImporter.import({
        fileName: "empty.mm",
        text: "<map version='1.0.1' />",
      }),
    ).rejects.toMatchObject({
      code: "empty-document",
    })
  })

  it("drops unsafe links from FreeMind rich-text notes", async () => {
    const { document, warnings } = await freemindImporter.import({
      fileName: "unsafe.mm",
      text: `
        <map>
          <node TEXT="安全检查">
            <richcontent TYPE="NOTE">
              <html><body><a href="javascript:alert(1)">不可信链接</a></body></html>
            </richcontent>
          </node>
        </map>
      `,
    })

    const root = nodeByText(document, "安全检查")
    expect(root?.notesMarkdown).toBe("不可信链接")
    expect(root?.notesMarkdown).not.toContain("javascript:")
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "unsafe-rich-link-ignored",
          kind: "ignored",
        }),
      ]),
    )
  })

  it("sanitizes Markdown-like unsafe links in FreeMind note text", async () => {
    const { document, warnings } = await freemindImporter.import({
      fileName: "unsafe-text.mm",
      text: `
        <map>
          <node TEXT="安全检查">
            <richcontent TYPE="NOTE">
              <html><body><p>保留[文字](javascript:alert(1))内容。</p></body></html>
            </richcontent>
          </node>
        </map>
      `,
    })

    const root = nodeByText(document, "安全检查")
    expect(root?.notesMarkdown).toBe("保留文字内容。")
    expect(warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "unsafe-rich-link-ignored",
          kind: "ignored",
        }),
      ]),
    )
  })

  it("rejects excessively deep FreeMind hierarchies", async () => {
    const depth = 257
    const text = `<map>${'<node TEXT="层级">'.repeat(
      depth,
    )}${"</node>".repeat(depth)}</map>`

    await expect(
      freemindImporter.import({ fileName: "deep.mm", text }),
    ).rejects.toMatchObject({
      code: "malformed-input",
    })
  })
})
