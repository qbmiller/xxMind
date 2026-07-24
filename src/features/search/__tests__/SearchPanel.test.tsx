import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import {
  createMindDocument,
  createMindNode,
} from "../../../domain/document/factory"
import { SearchPanel } from "../SearchPanel"
import { DocumentSearchIndex } from "../searchIndex"

describe("SearchPanel", () => {
  it("refreshes the same index instance when the document changes", async () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes["root-1"].notesMarkdown = "旧的发布清单"
    const index = new DocumentSearchIndex(document)
    const props = {
      index,
      onClose: () => undefined,
      onReplace: () => undefined,
      onSelectResult: () => undefined,
    }
    const { rerender } = render(
      <SearchPanel document={document} {...props} />,
    )
    const user = userEvent.setup()
    await user.type(
      screen.getByRole("searchbox", { name: "查找内容" }),
      "发布",
    )
    expect(
      screen.getByRole("button", { name: /中心主题，备注/ }),
    ).toBeInTheDocument()

    const changed = structuredClone(document)
    changed.nodes["root-1"].notesMarkdown = "新的上线清单"
    rerender(<SearchPanel document={changed} {...props} />)

    expect(
      screen.queryByRole("button", { name: /中心主题，备注/ }),
    ).not.toBeInTheDocument()
  })

  it("searches, filters, selects a result, and requests replacement", async () => {
    const user = userEvent.setup()
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      text: "发布计划",
    })
    document.nodes.child.tags = ["上线"]
    document.nodes.child.task = { completed: false }
    const onSelectResult = vi.fn()
    const onReplace = vi.fn()

    render(
      <SearchPanel
        document={document}
        index={new DocumentSearchIndex(document)}
        onClose={() => undefined}
        onReplace={onReplace}
        onSelectResult={onSelectResult}
      />,
    )

    await user.type(
      screen.getByRole("searchbox", { name: "查找内容" }),
      "发布",
    )
    await user.selectOptions(
      screen.getByRole("combobox", { name: "标签筛选" }),
      "上线",
    )
    await user.selectOptions(
      screen.getByRole("combobox", { name: "任务筛选" }),
      "incomplete",
    )
    await user.click(screen.getByRole("button", { name: /发布计划/ }))
    expect(onSelectResult).toHaveBeenCalledWith("child")

    await user.type(
      screen.getByRole("textbox", { name: "替换为" }),
      "上线",
    )
    await user.click(screen.getByRole("button", { name: "全部替换" }))
    expect(onReplace).toHaveBeenCalledWith("发布", "上线", ["child"])
  })
})
