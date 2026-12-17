import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { NodeTextEditor } from "../NodeTextEditor"

describe("NodeTextEditor", () => {
  it("leaves Escape to the IME during composition and commits after it ends", () => {
    const onCommit = vi.fn()
    render(<NodeTextEditor value="主题" onCommit={onCommit} />)
    const editor = screen.getByLabelText("节点标题")
    fireEvent.keyDown(editor, { key: "Escape", isComposing: true })
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.change(editor, { target: { value: "项目计划" } })
    fireEvent.keyDown(editor, { key: "Escape" })
    expect(onCommit).toHaveBeenCalledWith("项目计划")
  })

  it("inserts a newline with Control+Enter and commits with Enter", async () => {
    const user = userEvent.setup()
    const onCommit = vi.fn()
    render(<NodeTextEditor value="主题" onCommit={onCommit} />)
    const editor = screen.getByRole("textbox", { name: "节点标题" })

    await user.clear(editor)
    await user.type(editor, "第一行{Control>}{Enter}{/Control}第二行")
    expect(onCommit).not.toHaveBeenCalled()

    fireEvent.keyDown(editor, { key: "Enter" })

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
