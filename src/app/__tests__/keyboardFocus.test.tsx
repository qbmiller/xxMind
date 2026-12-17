import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { App } from "../App"

describe("keyboard node creation focus", () => {
  it("replaces a selected title, commits with Escape and stays ready to type", async () => {
    const user = userEvent.setup()
    render(<App />)
    fireEvent.click(await screen.findByText("中心主题"))
    await waitFor(() => expect(screen.getByLabelText("输入以替换节点标题")).toHaveFocus())
    await user.keyboard("nihao{Escape}")
    expect(await screen.findByText("nihao")).toBeInTheDocument()
    await user.keyboard("你好{Escape}")
    expect(await screen.findByText("你好")).toBeInTheDocument()
    await user.keyboard("{Meta>}z{/Meta}")
    expect(await screen.findByText("nihao")).toBeInTheDocument()
  })

  it("adds a child from a collapsed branch and starts editing it", async () => {
    const user = userEvent.setup()
    render(<App />)
    const root = await screen.findByText("中心主题")
    fireEvent.mouseEnter(root)
    fireEvent.click(await screen.findByLabelText("添加子主题"))
    await waitFor(() => expect(screen.getByLabelText("节点标题")).toHaveFocus())
    await user.keyboard("第一项{Enter}")
    expect(await screen.findByText("第一项")).toBeInTheDocument()
    fireEvent.mouseEnter(root)
    fireEvent.click(await screen.findByLabelText("折叠分支"))
    await waitFor(() => expect(screen.queryByText("第一项")).toBeNull())
    expect(await screen.findByLabelText("展开分支")).toHaveTextContent("1")
    fireEvent.click(screen.getByLabelText("添加子主题"))
    expect(await screen.findByText("第一项")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText("节点标题")).toHaveFocus())
  })

  it("types into a child immediately after creating it with Tab", async () => {
    const user = userEvent.setup()
    render(<App />)

    fireEvent.click(await screen.findByText("中心主题"))
    await user.keyboard("{Tab}")

    const editor = await screen.findByLabelText("节点标题")
    await waitFor(() => expect(editor).toHaveFocus())
    await user.keyboard("直接输入")

    expect(editor).toHaveValue("直接输入")
  })
})
