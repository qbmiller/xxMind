import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { App } from "../App"

function textFile(name: string, content: string, type: string): File {
  const file = new File([content], name, { type })
  Object.defineProperty(file, "text", {
    value: vi.fn().mockResolvedValue(content),
  })
  return file
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe("document import workflow", () => {
  it("opens imported Markdown as a new unsaved document", async () => {
    const user = userEvent.setup()
    render(<App />)
    const file = textFile(
      "release.md",
      "# 发布计划\n\n发布说明\n\n- 准备\n",
      "text/markdown",
    )

    await user.upload(
      screen.getByLabelText("选择要导入的文档"),
      file,
    )

    expect(
      await screen.findByRole("dialog", { name: "导入完成" }),
    ).toHaveTextContent("2 个节点")
    expect(screen.getByText("release")).toBeInTheDocument()
    expect(screen.getByText("已修改")).toBeInTheDocument()
  })

  it("keeps the current document when import fails", async () => {
    const user = userEvent.setup()
    render(<App />)
    const file = textFile(
      "broken.opml",
      "<opml><body><outline text='broken'></body>",
      "text/xml",
    )

    await user.upload(
      screen.getByLabelText("选择要导入的文档"),
      file,
    )

    expect(
      await screen.findByRole("dialog", { name: "无法导入文件" }),
    ).toBeInTheDocument()
    expect(screen.getByText("未命名导图")).toBeInTheDocument()
    expect(screen.getByText("已保存")).toBeInTheDocument()
  })

  it("asks before replacing a document with unsaved changes", async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false)
    render(<App />)

    fireEvent.doubleClick(await screen.findByText("中心主题"))
    const editor = screen.getByLabelText("节点标题")
    await user.clear(editor)
    await user.type(editor, "未保存编辑")
    fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true })
    await screen.findByText("未保存编辑")

    const input = screen.getByLabelText("选择要导入的文档")
    const file = textFile(
      "replacement.md",
      "# 不应导入\n",
      "text/markdown",
    )
    await user.upload(input, file)

    expect(confirm).toHaveBeenCalledOnce()
    expect(file.text).not.toHaveBeenCalled()
    expect(screen.getByText("未保存编辑")).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("rejects oversized files before reading them into memory", async () => {
    const user = userEvent.setup()
    const file = textFile("oversized.md", "# 超大文件\n", "text/markdown")
    Object.defineProperty(file, "size", {
      value: 8 * 1024 * 1024 + 1,
    })
    render(<App />)

    await user.upload(
      screen.getByLabelText("选择要导入的文档"),
      file,
    )

    expect(
      await screen.findByRole("dialog", { name: "无法导入文件" }),
    ).toHaveTextContent("8 MB")
    expect(file.text).not.toHaveBeenCalled()
  })

  it("keeps only the newest concurrent import result", async () => {
    const user = userEvent.setup()
    const slowText = deferred<string>()
    const slowFile = new File([""], "slow.md", {
      type: "text/markdown",
    })
    Object.defineProperty(slowFile, "text", {
      value: vi.fn().mockReturnValue(slowText.promise),
    })
    const fastFile = textFile(
      "fast.md",
      "# 较新的导入\n",
      "text/markdown",
    )
    render(<App />)
    const input = screen.getByLabelText("选择要导入的文档")

    await user.upload(input, slowFile)
    await user.upload(input, fastFile)
    expect(
      await screen.findByRole("dialog", { name: "导入完成" }),
    ).toHaveTextContent("Markdown")
    expect(screen.getByText("fast")).toBeInTheDocument()

    await act(async () => {
      slowText.resolve("# 较旧的导入\n")
      await slowText.promise
    })

    await waitFor(() => {
      expect(screen.getByText("fast")).toBeInTheDocument()
    })
    expect(screen.queryByText("slow")).not.toBeInTheDocument()
  })

  it("does not overwrite edits made while an import is reading", async () => {
    const user = userEvent.setup()
    const slowText = deferred<string>()
    const file = new File([""], "slow.md", {
      type: "text/markdown",
    })
    Object.defineProperty(file, "text", {
      value: vi.fn().mockReturnValue(slowText.promise),
    })
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false)
    render(<App />)

    await user.upload(
      screen.getByLabelText("选择要导入的文档"),
      file,
    )
    fireEvent.doubleClick(await screen.findByText("中心主题"))
    const editor = screen.getByLabelText("节点标题")
    await user.clear(editor)
    await user.type(editor, "读取期间编辑")
    fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true })

    await act(async () => {
      slowText.resolve("# 不应覆盖\n")
      await slowText.promise
    })

    await waitFor(() => expect(confirm).toHaveBeenCalledOnce())
    expect(screen.getByText("未命名导图")).toBeInTheDocument()
    expect(screen.getByText("已修改")).toBeInTheDocument()
    expect(screen.queryByText("slow")).not.toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})
