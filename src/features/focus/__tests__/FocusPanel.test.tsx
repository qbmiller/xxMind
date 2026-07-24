import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { FocusPanel } from "../FocusPanel"

describe("FocusPanel", () => {
  it("exposes current, subtree, depth, and branch focus controls", async () => {
    const user = userEvent.setup()
    const onToggleCurrent = vi.fn()
    const onSetSubtree = vi.fn()
    const onSetDepth = vi.fn()
    const onToggleBranchFocus = vi.fn()

    render(
      <FocusPanel
        currentFolded={false}
        focusActive={false}
        selectedNodeLabel="交付分支"
        onClose={() => undefined}
        onSetDepth={onSetDepth}
        onSetSubtree={onSetSubtree}
        onToggleBranchFocus={onToggleBranchFocus}
        onToggleCurrent={onToggleCurrent}
      />,
    )

    await user.click(screen.getByRole("button", { name: "折叠当前节点" }))
    await user.click(screen.getByRole("button", { name: "展开整棵子树" }))
    await user.clear(screen.getByRole("spinbutton", { name: "展开层级" }))
    await user.type(
      screen.getByRole("spinbutton", { name: "展开层级" }),
      "3",
    )
    await user.click(screen.getByRole("button", { name: "应用展开层级" }))
    await user.click(screen.getByRole("button", { name: "聚焦此分支" }))

    expect(onToggleCurrent).toHaveBeenCalledOnce()
    expect(onSetSubtree).toHaveBeenCalledWith(false)
    expect(onSetDepth).toHaveBeenCalledWith(3)
    expect(onToggleBranchFocus).toHaveBeenCalledOnce()
  })
})
