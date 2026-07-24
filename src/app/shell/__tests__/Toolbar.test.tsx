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

  it("exposes relation, summary, and image tools for the current selection", async () => {
    const user = userEvent.setup()
    const onAssociation = vi.fn()
    const onSummary = vi.fn()
    const onImage = vi.fn()
    render(
      <Toolbar
        documentTitle="产品路线"
        isDirty
        inspectorOpen
        viewMenuOpen={false}
        canCreateAssociation
        canCreateSummary
        canAttachImage
        onAssociation={onAssociation}
        onSummary={onSummary}
        onImage={onImage}
        onInspectorToggle={() => undefined}
        onViewMenuToggle={() => undefined}
      />,
    )

    await user.click(screen.getByRole("button", { name: "创建关联" }))
    await user.click(screen.getByRole("button", { name: "创建总结" }))
    await user.click(screen.getByRole("button", { name: "添加图片" }))

    expect(onAssociation).toHaveBeenCalledOnce()
    expect(onSummary).toHaveBeenCalledOnce()
    expect(onImage).toHaveBeenCalledOnce()
  })

  it("opens document import from the toolbar", async () => {
    const user = userEvent.setup()
    const onImport = vi.fn()
    render(
      <Toolbar
        documentTitle="产品路线"
        isDirty={false}
        inspectorOpen
        viewMenuOpen={false}
        onImport={onImport}
        onInspectorToggle={() => undefined}
        onViewMenuToggle={() => undefined}
      />,
    )

    await user.click(screen.getByRole("button", { name: "导入文档" }))

    expect(onImport).toHaveBeenCalledOnce()
  })

  it("opens document export from the toolbar", async () => {
    const user = userEvent.setup()
    const onExport = vi.fn()
    render(
      <Toolbar
        documentTitle="产品路线"
        isDirty={false}
        inspectorOpen
        viewMenuOpen={false}
        onExport={onExport}
        onInspectorToggle={() => undefined}
        onViewMenuToggle={() => undefined}
      />,
    )

    await user.click(screen.getByRole("button", { name: "导出" }))

    expect(onExport).toHaveBeenCalledOnce()
  })
})
