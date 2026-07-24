import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ExportDialog } from "../ExportDialog"

describe("ExportDialog", () => {
  it("submits visual format, scope, and transparency settings", async () => {
    const user = userEvent.setup()
    const onExport = vi.fn().mockResolvedValue([
      {
        code: "styles-degraded",
        kind: "degraded",
        message: "部分样式已降级。",
      },
    ])
    render(
      <ExportDialog
        selectedNodeCount={2}
        onClose={() => undefined}
        onExport={onExport}
      />,
    )

    await user.selectOptions(screen.getByLabelText("格式"), "png")
    await user.click(screen.getByRole("button", { name: "已选节点" }))
    await user.click(screen.getByRole("checkbox", { name: "透明背景" }))
    await user.click(
      screen.getByRole("button", { name: "选择位置并导出" }),
    )

    expect(onExport).toHaveBeenCalledWith({
      format: "png",
      scope: "selection",
      transparent: true,
      pdfPageMode: "single-page",
    })
    expect(await screen.findByText("导出完成")).toBeInTheDocument()
    expect(screen.getByText("部分样式已降级。")).toBeInTheDocument()
  })

  it("disables selection export when no nodes are selected", async () => {
    const user = userEvent.setup()
    render(
      <ExportDialog
        selectedNodeCount={0}
        onClose={() => undefined}
        onExport={vi.fn()}
      />,
    )

    await user.selectOptions(screen.getByLabelText("格式"), "svg")

    expect(
      screen.getByRole("button", { name: "已选节点" }),
    ).toBeDisabled()
  })
})
