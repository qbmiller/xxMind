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
})
