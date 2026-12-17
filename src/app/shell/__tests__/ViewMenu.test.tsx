import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { NodeTextEditor } from "../../../features/editor/NodeTextEditor"
import { ViewMenu } from "../ViewMenu"

describe("ViewMenu", () => {
  it.each([
    ["Shift + Enter", "shiftKey"],
    ["Command + Enter", "metaKey"],
  ])("uses %s to split the title at the caret", async (label, modifier) => {
    const user = userEvent.setup()
    const onCommit = vi.fn()
    render(
      <>
        <ViewMenu mode="mindmap" onModeChange={vi.fn()} />
        <NodeTextEditor value="项目计划" onCommit={onCommit} />
      </>,
    )
    const option = screen.getByRole("menuitemradio", { name: label })
    fireEvent.click(option)
    expect(option).toHaveAttribute("aria-checked", "true")
    expect(localStorage.getItem("xxmind.editor.newlineModifier")).toBe(modifier)
    const editor = screen.getByLabelText<HTMLTextAreaElement>("节点标题")
    editor.setSelectionRange(2, 2)
    fireEvent.keyDown(editor, { key: "Enter", [modifier]: true })
    expect(editor).toHaveValue("项目\n计划")
    expect(editor.selectionStart).toBe(3)
    expect(onCommit).not.toHaveBeenCalled()
    await user.keyboard("{Enter}")
    expect(onCommit).toHaveBeenCalledWith("项目\n计划")
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Control + Enter" }))
  })

  it("lets the user choose the outline view", async () => {
    const user = userEvent.setup()
    const onModeChange = vi.fn()
    render(<ViewMenu mode="mindmap" onModeChange={onModeChange} />)

    await user.click(screen.getByRole("menuitemradio", { name: "大纲" }))

    expect(onModeChange).toHaveBeenCalledWith("outline")
  })
})
