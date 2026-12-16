import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { NodeTextEditor } from "../NodeTextEditor"

describe("NodeTextEditor", () => {
  it("keeps plain Enter as a newline and commits with Cmd+Enter", async () => {
    const user = userEvent.setup()
    const onCommit = vi.fn()
    render(<NodeTextEditor value="主题" onCommit={onCommit} />)
    const editor = screen.getByRole("textbox", { name: "节点标题" })

    await user.clear(editor)
    await user.type(editor, "第一行{Enter}第二行")
    expect(onCommit).not.toHaveBeenCalled()

    fireEvent.keyDown(editor, { key: "Enter", metaKey: true })

    expect(onCommit).toHaveBeenCalledWith("第一行\n第二行")
  })

  it("commits the current title and creates a child with Tab", () => {
    const onCommit = vi.fn()
    const onCreateChild = vi.fn()
    render(
      <NodeTextEditor
        value="主题"
        onCommit={onCommit}
        onCreateChild={onCreateChild}
      />,
    )

    fireEvent.keyDown(screen.getByRole("textbox", { name: "节点标题" }), {
      key: "Tab",
    })

    expect(onCommit).toHaveBeenCalledWith("主题")
    expect(onCreateChild).toHaveBeenCalledOnce()
  })
})
