import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { useStore } from "zustand"
import { describe, expect, it } from "vitest"
import { createMindDocument, createMindNode } from "../../../domain/document/factory"
import { createDocumentStore } from "../../../state/documentStore"
import { OutlineView } from "../OutlineView"

describe("OutlineView", () => {
  it("edits the same canonical document used by the canvas", async () => {
    const user = userEvent.setup()
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.child = createMindNode({
      id: "child",
      parentId: "root-1",
      text: "旧标题",
    })
    const store = createDocumentStore(document)

    function Harness() {
      const current = useStore(store, (state) => state.document)
      const [selectedNodeIds, setSelectedNodeIds] = useState(["child"])
      return (
        <>
          <OutlineView
            document={current}
            selectedNodeIds={selectedNodeIds}
            onSelectionChange={setSelectedNodeIds}
            onCommand={(command) => store.getState().execute(command)}
          />
          <output aria-label="画布标题">
            {current.nodes.child.text.plainText}
          </output>
        </>
      )
    }

    render(<Harness />)
    await user.dblClick(screen.getByRole("treeitem", { name: /旧标题/ }))
    const editor = screen.getByRole("textbox", { name: "节点标题" })
    await user.clear(editor)
    await user.type(editor, "同步后的标题")
    fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true })

    await waitFor(() => {
      expect(screen.getByRole("status", { name: "画布标题" })).toHaveTextContent(
        "同步后的标题",
      )
    })
  })

  it("reorders siblings through the shared document command", async () => {
    const user = userEvent.setup()
    const document = createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    })
    document.nodes.first = createMindNode({
      id: "first",
      parentId: "root-1",
      order: 0,
      text: "第一项",
    })
    document.nodes.second = createMindNode({
      id: "second",
      parentId: "root-1",
      order: 1,
      text: "第二项",
    })
    const store = createDocumentStore(document)

    function Harness() {
      const current = useStore(store, (state) => state.document)
      return (
        <OutlineView
          document={current}
          selectedNodeIds={["first"]}
          onSelectionChange={() => undefined}
          onCommand={(command) => store.getState().execute(command)}
        />
      )
    }

    render(<Harness />)
    const firstRow = screen.getByRole("treeitem", { name: "第一项" })
    await user.click(within(firstRow).getByRole("button", { name: "下移" }))

    expect(store.getState().document.nodes.first.order).toBe(1)
    expect(store.getState().document.nodes.second.order).toBe(0)
  })
})
