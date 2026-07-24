import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ImportReportDialog } from "../ImportReportDialog"
import type { ImportFailureReport, ImportSuccessReport } from "../report"

describe("ImportReportDialog", () => {
  it("shows imported counts and categorized warnings", async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const report: ImportSuccessReport = {
      status: "success",
      formatLabel: "FreeMind",
      counts: {
        roots: 2,
        nodes: 8,
        notes: 1,
        links: 2,
        folded: 3,
      },
      degraded: [
        {
          code: "style-degraded",
          kind: "degraded",
          message: "阴影样式已使用默认样式。",
        },
      ],
      ignored: [
        {
          code: "icon-ignored",
          kind: "ignored",
          message: "图标未导入。",
        },
      ],
      notices: [],
    }

    render(<ImportReportDialog report={report} onClose={onClose} />)

    expect(
      screen.getByRole("dialog", { name: "导入完成" }),
    ).toHaveTextContent("FreeMind")
    expect(screen.getByText("8 个节点")).toBeInTheDocument()
    expect(screen.getByText("2 个根主题")).toBeInTheDocument()
    expect(screen.getByText("阴影样式已使用默认样式。")).toBeInTheDocument()
    expect(screen.getByText("图标未导入。")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "关闭" }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it("shows only the safe failure title and message", () => {
    const report: ImportFailureReport = {
      status: "failure",
      code: "malformed-input",
      title: "无法导入文件",
      message: "文件结构无效。",
    }

    render(
      <ImportReportDialog report={report} onClose={() => undefined} />,
    )

    const dialog = screen.getByRole("dialog", { name: "无法导入文件" })
    expect(dialog).toHaveTextContent("文件结构无效。")
    expect(dialog).not.toHaveTextContent("malformed-input")
    expect(dialog).not.toHaveTextContent("/Users/")
  })
})
