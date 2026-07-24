import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { AssociationEditor } from "../AssociationEditor"
import { SummaryEditor } from "../SummaryEditor"

describe("relation editors", () => {
  it("creates an association with a user-entered label", async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn()
    render(
      <AssociationEditor
        sourceLabel="需求"
        targetLabel="交付"
        onCreate={onCreate}
        onCancel={() => undefined}
      />,
    )

    await user.type(screen.getByRole("textbox", { name: "关联标签" }), "依赖")
    await user.click(screen.getByRole("button", { name: "创建关联" }))

    expect(onCreate).toHaveBeenCalledWith("依赖")
  })

  it("creates a summary from manual text without an AI action", async () => {
    const user = userEvent.setup()
    const onCreate = vi.fn()
    render(
      <SummaryEditor
        memberCount={3}
        onCreate={onCreate}
        onCancel={() => undefined}
      />,
    )

    await user.type(screen.getByRole("textbox", { name: "总结文字" }), "阶段结论")
    await user.selectOptions(screen.getByRole("combobox", { name: "总结方向" }), "bottom")
    await user.click(screen.getByRole("button", { name: "创建总结" }))

    expect(onCreate).toHaveBeenCalledWith({
      text: "阶段结论",
      direction: "bottom",
    })
    expect(screen.queryByText(/AI/i)).not.toBeInTheDocument()
  })
})
