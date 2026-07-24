import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { Toolbar } from "../Toolbar"

describe("Toolbar", () => {
  it("lets the user collapse the inspector", async () => {
    const user = userEvent.setup()
    const onInspectorToggle = vi.fn()
    render(
      <Toolbar
        documentTitle="产品路线"
        isDirty={false}
        inspectorOpen
        viewMenuOpen={false}
        onInspectorToggle={onInspectorToggle}
        onViewMenuToggle={() => undefined}
      />,
    )

    await user.click(screen.getByRole("button", { name: "隐藏检查器" }))

    expect(onInspectorToggle).toHaveBeenCalledOnce()
  })
})
