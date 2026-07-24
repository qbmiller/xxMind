import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { NotesEditor } from "../NotesEditor"
import { TagEditor } from "../TagEditor"
import { TaskToggle } from "../TaskToggle"

describe("metadata editors", () => {
  it("commits Markdown notes on blur", async () => {
    const user = userEvent.setup()
    const onCommit = vi.fn()
    render(
      <NotesEditor
        disabled={false}
        value="原备注"
        onCommit={onCommit}
      />,
    )

    const editor = screen.getByRole("textbox", { name: "Markdown 备注" })
    await user.clear(editor)
    await user.type(editor, "新备注")
    await user.tab()

    expect(onCommit).toHaveBeenCalledWith("新备注")
  })

  it("adds and removes normalized tags", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <TagEditor
        disabled={false}
        tags={["上线"]}
        onChange={onChange}
      />,
    )

    await user.type(
      screen.getByRole("textbox", { name: "添加标签" }),
      " 重要 {Enter}",
    )
    expect(onChange).toHaveBeenCalledWith(["上线", "重要"])

    await user.click(screen.getByRole("button", { name: "移除标签 上线" }))
    expect(onChange).toHaveBeenCalledWith([])
  })

  it("sets non-task, incomplete, and completed states", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <TaskToggle
        disabled={false}
        task={{ completed: false }}
        onChange={onChange}
      />,
    )

    await user.click(screen.getByRole("radio", { name: "已完成" }))
    await user.click(screen.getByRole("radio", { name: "非任务" }))

    expect(onChange).toHaveBeenNthCalledWith(1, { completed: true })
    expect(onChange).toHaveBeenNthCalledWith(2, null)
  })
})
