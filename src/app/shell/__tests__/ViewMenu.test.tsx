import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ViewMenu } from "../ViewMenu"

describe("ViewMenu", () => {
  it("lets the user choose the outline view", async () => {
    const user = userEvent.setup()
    const onModeChange = vi.fn()
    render(<ViewMenu mode="mindmap" onModeChange={onModeChange} />)

    await user.click(screen.getByRole("menuitemradio", { name: "大纲" }))

    expect(onModeChange).toHaveBeenCalledWith("outline")
  })
})
