import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { createMindDocument, createMindNode } from "../../../domain/document/factory"
import { MindCanvas } from "../MindCanvas"
import type { LayoutResult } from "../../layout/types"

describe("MindCanvas", () => {
  it("renders visible document nodes in the canvas", async () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      text: "交付计划",
    })
    const layout: LayoutResult = {
      nodes: {
        "root-1": {
          id: "root-1",
          position: { x: 100, y: 100 },
          width: 112,
          height: 38,
        },
        child: {
          id: "child",
          position: { x: 280, y: 100 },
          width: 112,
          height: 38,
        },
      },
      edges: [
        {
          id: "tree-root-1-child",
          source: "root-1",
          target: "child",
        },
      ],
    }

    render(
      <MindCanvas
        document={document}
        layoutDocument={async () => layout}
      />,
    )

    expect(await screen.findByText("中心主题")).toBeInTheDocument()
    expect(await screen.findByText("交付计划")).toBeInTheDocument()
    expect(
      screen.getByRole("application", { name: "思维导图画布" }),
    ).toBeVisible()
  })

  it("does not loop when unchanged selection is stored by its parent", async () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    const layout: LayoutResult = {
      nodes: {
        "root-1": {
          id: "root-1",
          position: { x: 100, y: 100 },
          width: 112,
          height: 38,
        },
      },
      edges: [],
    }
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)

    function SelectionHarness() {
      const [, setSelectedNodeIds] = useState<string[]>([])
      return (
        <MindCanvas
          document={document}
          layoutDocument={async () => layout}
          onSelectionChange={setSelectedNodeIds}
        />
      )
    }

    render(<SelectionHarness />)
    expect(await screen.findByText("中心主题")).toBeInTheDocument()
    await new Promise((resolve) => window.setTimeout(resolve, 30))

    expect(
      consoleError.mock.calls.some(([message]) =>
        String(message).includes("Maximum update depth exceeded"),
      ),
    ).toBe(false)
    consoleError.mockRestore()
  })

  it("edits a node title inline on double click", async () => {
    const user = userEvent.setup()
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    const onNodeTextEdit = vi.fn()
    const layout: LayoutResult = {
      nodes: {
        "root-1": {
          id: "root-1",
          position: { x: 100, y: 100 },
          width: 112,
          height: 38,
        },
      },
      edges: [],
    }
    render(
      <MindCanvas
        document={document}
        layoutDocument={async () => layout}
        onNodeTextEdit={onNodeTextEdit}
      />,
    )

    fireEvent.doubleClick(await screen.findByText("中心主题"))
    const editor = screen.getByLabelText("节点标题")
    await user.clear(editor)
    await user.type(editor, "产品{Enter}路线")
    fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true })

    expect(onNodeTextEdit).toHaveBeenCalledWith("root-1", "产品\n路线")
  })
})
