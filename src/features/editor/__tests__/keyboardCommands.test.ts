import { describe, expect, it } from "vitest"
import { createMindDocument, createMindNode } from "../../../domain/document/factory"
import { resolveKeyboardAction } from "../keyboardCommands"

function createDocument() {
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
  document.nodes.detail = createMindNode({
    id: "detail",
    parentId: "first",
    order: 0,
    text: "细节",
  })
  return document
}

describe("editor keyboard commands", () => {
  it("creates a sibling with Enter", () => {
    const action = resolveKeyboardAction(
      createDocument(),
      "first",
      { key: "Enter" },
      () => "new-sibling",
    )

    expect(action).toMatchObject({
      handled: true,
      selectNodeId: "new-sibling",
      startEditing: true,
      command: {
        type: "node/create",
        node: {
          id: "new-sibling",
          parentId: "root-1",
          order: 1,
        },
      },
    })
  })

  it("creates a child with Tab", () => {
    const action = resolveKeyboardAction(
      createDocument(),
      "second",
      { key: "Tab" },
      () => "new-child",
    )

    expect(action.command).toMatchObject({
      type: "node/create",
      node: {
        id: "new-child",
        parentId: "second",
        order: 0,
      },
    })
    expect(action.startEditing).toBe(true)
  })

  it("deletes a selected subtree and selects its parent", () => {
    const action = resolveKeyboardAction(createDocument(), "first", {
      key: "Delete",
    })

    expect(action).toEqual({
      handled: true,
      command: { type: "node/delete-subtree", nodeId: "first" },
      selectNodeId: "root-1",
    })
  })

  it("keeps the final root node", () => {
    const action = resolveKeyboardAction(createDocument(), "root-1", {
      key: "Backspace",
    })

    expect(action).toEqual({ handled: false })
  })

  it("promotes a nested node with Shift+Tab", () => {
    const action = resolveKeyboardAction(createDocument(), "detail", {
      key: "Tab",
      shiftKey: true,
    })

    expect(action.command).toEqual({
      type: "node/reparent",
      nodeId: "detail",
      parentId: "root-1",
      order: 1,
    })
  })

  it("navigates through parents, children and siblings", () => {
    const document = createDocument()

    expect(
      resolveKeyboardAction(document, "second", { key: "ArrowUp" }).selectNodeId,
    ).toBe("first")
    expect(
      resolveKeyboardAction(document, "first", { key: "ArrowRight" }).selectNodeId,
    ).toBe("detail")
    expect(
      resolveKeyboardAction(document, "detail", { key: "ArrowLeft" }).selectNodeId,
    ).toBe("first")
  })

  it("toggles folding with Space", () => {
    const action = resolveKeyboardAction(createDocument(), "first", {
      key: " ",
    })

    expect(action.command).toEqual({
      type: "node/set-folded",
      nodeId: "first",
      folded: true,
    })
  })
})
