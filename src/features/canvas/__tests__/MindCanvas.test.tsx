import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { createMindDocument, createMindNode } from "../../../domain/document/factory"
import { branchDirectionForDrop, MindCanvas } from "../MindCanvas"
import type { LayoutResult } from "../../layout/types"

describe("MindCanvas", () => {
  it("chooses the side of the root that a branch is dropped on", () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
    })
    document.nodes.grandchild = createMindNode({
      id: "grandchild",
      parentId: "child",
    })
    const layout: LayoutResult = {
      nodes: {
        "root-1": {
          id: "root-1",
          position: { x: 200, y: 100 },
          width: 112,
          height: 38,
        },
        child: {
          id: "child",
          position: { x: 30, y: 100 },
          width: 112,
          height: 38,
        },
        grandchild: {
          id: "grandchild",
          position: { x: -150, y: 100 },
          width: 112,
          height: 38,
        },
      },
      edges: [],
    }

    expect(
      branchDirectionForDrop(document, "child", { x: 420, y: 100 }, layout),
    ).toEqual({ branchId: "child", direction: "right" })
    expect(
      branchDirectionForDrop(
        document,
        "grandchild",
        { x: -110, y: 100 },
        layout,
      ),
    ).toEqual({ branchId: "child", direction: "left" })
    expect(
      branchDirectionForDrop(document, "child", { x: 205, y: 100 }, layout),
    ).toBeUndefined()
  })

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
    await user.type(editor, "产品{Control>}{Enter}{/Control}路线")
    fireEvent.keyDown(editor, { key: "Enter" })

    expect(onNodeTextEdit).toHaveBeenCalledWith("root-1", "产品\n路线")
  })

  it("opens a requested node title editor after the node is laid out", async () => {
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

    render(
      <MindCanvas
        document={document}
        editRequest={{ nodeId: "root-1", requestId: 1 }}
        layoutDocument={async () => layout}
      />,
    )

    const editor = await screen.findByLabelText("节点标题")
    await waitFor(() => expect(editor).toHaveFocus())
    expect(editor.closest(".react-flow__node")).not.toHaveAttribute("tabindex")
  })

  it("keeps only the latest requested node in editing mode", async () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      text: "子主题",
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
      edges: [],
    }
    const layoutDocument = async () => layout
    const { rerender } = render(
      <MindCanvas
        document={document}
        editRequest={{ nodeId: "root-1", requestId: 1 }}
        layoutDocument={layoutDocument}
      />,
    )

    expect(await screen.findByLabelText("节点标题")).toHaveValue("中心主题")

    rerender(
      <MindCanvas
        document={document}
        editRequest={{ nodeId: "child", requestId: 2 }}
        layoutDocument={layoutDocument}
      />,
    )

    await waitFor(() => {
      expect(screen.getAllByLabelText("节点标题")).toHaveLength(1)
      expect(screen.getByLabelText("节点标题")).toHaveValue("子主题")
    })
    expect(screen.getByText("中心主题")).toBeInTheDocument()
  })

  it("renders a visible association label between arbitrary nodes", async () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      text: "交付",
    })
    document.associations.push({
      id: "association-1",
      sourceNodeId: "root-1",
      targetNodeId: "child",
      label: "依赖",
      style: { color: "#cc5544", width: 3 },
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
          position: { x: 320, y: 180 },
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
      />,
    )

    expect(await screen.findByText("依赖")).toBeVisible()
  })

  it("draws a cross-root summary from its current layout bounds", async () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes["root-2"] = createMindNode({
      id: "root-2",
      text: "第二根主题",
    })
    document.roots.push({
      nodeId: "root-2",
      position: { x: 360, y: 180 },
      layout: "right",
    })
    document.nodes["summary-node"] = createMindNode({
      id: "summary-node",
      text: "阶段总结",
    })
    document.roots.push({
      nodeId: "summary-node",
      position: { x: 620, y: 120 },
      layout: "right",
    })
    document.summaries.push({
      id: "summary-1",
      memberNodeIds: ["root-1", "root-2"],
      summaryNodeId: "summary-node",
      direction: "right",
      style: {},
    })
    const layout: LayoutResult = {
      nodes: {
        "root-1": {
          id: "root-1",
          position: { x: 80, y: 80 },
          width: 112,
          height: 38,
        },
        "root-2": {
          id: "root-2",
          position: { x: 340, y: 220 },
          width: 112,
          height: 38,
        },
        "summary-node": {
          id: "summary-node",
          position: { x: 620, y: 140 },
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
      />,
    )

    expect(
      await screen.findByRole("img", { name: "总结关系：阶段总结" }),
    ).toBeVisible()
  })

  it("renders embedded image content and resolved local styles", async () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.assets["asset-1"] = {
      id: "asset-1",
      mediaType: "image/png",
      fileName: "roadmap.png",
      byteLength: 3,
      sha256: "abc123",
    }
    document.nodes["root-1"].image = {
      assetId: "asset-1",
      position: "left",
      width: 180,
    }
    document.nodes["root-1"].style.backgroundColor = "#ffdd73"
    document.nodes["root-1"].style.textAlign = "left"
    const layout: LayoutResult = {
      nodes: {
        "root-1": {
          id: "root-1",
          position: { x: 100, y: 100 },
          width: 300,
          height: 120,
        },
      },
      edges: [],
    }

    render(
      <MindCanvas
        document={document}
        assetUrls={{ "asset-1": "data:image/png;base64,AA==" }}
        layoutDocument={async () => layout}
      />,
    )

    const image = await screen.findByAltText("roadmap.png")
    expect(image).toHaveAttribute(
      "src",
      "data:image/png;base64,AA==",
    )
    expect(image.closest("figure")).toHaveAttribute(
      "data-image-position",
      "left",
    )
    expect(screen.getByText("中心主题").closest(".mind-node")).toHaveStyle({
      backgroundColor: "#ffdd73",
    })
    expect(screen.getByText("中心主题").closest(".mind-node")).toHaveStyle({
      textAlign: "left",
    })
  })

  it("accepts image files dropped on the canvas", async () => {
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    const onImageFiles = vi.fn()
    const image = new File([new Uint8Array([1, 2, 3])], "roadmap.png", {
      type: "image/png",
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
    render(
      <MindCanvas
        document={document}
        layoutDocument={async () => layout}
        onImageFiles={onImageFiles}
      />,
    )

    fireEvent.drop(
      screen.getByRole("application", { name: "思维导图画布" }),
      {
        dataTransfer: {
          files: [image],
          types: ["Files"],
        },
      },
    )

    expect(onImageFiles).toHaveBeenCalledWith([image])
  })
})
