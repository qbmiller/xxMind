import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { createMindDocument } from "../../../domain/document/factory"
import { Inspector } from "../Inspector"

describe("Inspector", () => {
  it("provides style, notes, tags and theme tabs", () => {
    render(
      <Inspector
        document={createMindDocument({
          documentId: "doc-1",
          rootId: "root-1",
        })}
        selectedNodeIds={[]}
        onThemeChange={() => undefined}
        onStyleChange={() => undefined}
        onImageChange={() => undefined}
      />,
    )

    expect(
      screen.getAllByRole("tab").map((tab) => tab.textContent),
    ).toEqual(["样式", "备注", "标签/任务", "主题"])
  })

  it("offers five built-in document themes", async () => {
    const user = userEvent.setup()
    render(
      <Inspector
        document={createMindDocument({
          documentId: "doc-1",
          rootId: "root-1",
        })}
        selectedNodeIds={[]}
        onThemeChange={() => undefined}
        onStyleChange={() => undefined}
        onImageChange={() => undefined}
      />,
    )

    await user.click(screen.getByRole("tab", { name: "主题" }))

    expect(screen.getAllByRole("radio")).toHaveLength(5)
  })

  it("applies node styles to the current selection", async () => {
    const user = userEvent.setup()
    const onStyleChange = vi.fn()
    render(
      <Inspector
        document={createMindDocument({
          documentId: "doc-1",
          rootId: "root-1",
        })}
        selectedNodeIds={["root-1"]}
        onThemeChange={() => undefined}
        onStyleChange={onStyleChange}
        onImageChange={() => undefined}
      />,
    )

    await user.click(screen.getByRole("radio", { name: "椭圆" }))

    expect(onStyleChange).toHaveBeenCalledWith({ shape: "ellipse" })
  })

  it("only offers bordered node shapes", () => {
    render(
      <Inspector
        document={createMindDocument({
          documentId: "doc-1",
          rootId: "root-1",
        })}
        selectedNodeIds={["root-1"]}
        onThemeChange={() => undefined}
        onStyleChange={() => undefined}
        onImageChange={() => undefined}
      />,
    )

    expect(screen.getByRole("radio", { name: "圆角矩形" })).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "矩形" })).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "椭圆" })).toBeInTheDocument()
    expect(screen.queryByRole("radio", { name: "纯文字" })).not.toBeInTheDocument()
    expect(screen.queryByRole("radio", { name: "下划线" })).not.toBeInTheDocument()
  })

  it("changes the selected root layout", async () => {
    const user = userEvent.setup()
    const onRootLayoutChange = vi.fn()
    render(
      <Inspector
        document={createMindDocument({
          documentId: "doc-1",
          rootId: "root-1",
        })}
        selectedNodeIds={["root-1"]}
        onThemeChange={() => undefined}
        onStyleChange={() => undefined}
        onImageChange={() => undefined}
        onRootLayoutChange={onRootLayoutChange}
      />,
    )

    await user.click(screen.getByRole("radio", { name: "上下对称" }))

    expect(onRootLayoutChange).toHaveBeenCalledWith(
      "root-1",
      "vertical-balanced",
    )
  })

  it("changes the selected image position", async () => {
    const user = userEvent.setup()
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes["root-1"].image = {
      assetId: "asset-1",
      position: "top",
      width: 180,
    }
    const onImageChange = vi.fn()
    render(
      <Inspector
        document={document}
        selectedNodeIds={["root-1"]}
        onThemeChange={() => undefined}
        onStyleChange={() => undefined}
        onImageChange={onImageChange}
      />,
    )

    await user.click(screen.getByRole("radio", { name: "图片在右侧" }))

    expect(onImageChange).toHaveBeenCalledWith({ position: "right" })
  })
})
