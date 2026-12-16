import { describe, expect, it } from "vitest"
import { createMindDocument, createMindNode } from "../../document/factory"
import {
  createAssociation,
  createSummary,
  createSummaryWithNode,
} from "../relationCommands"
import {
  createNode,
  deleteSubtree,
  editNodeText,
  reparentNode,
  setBranchDirection,
  setNodeFolded,
} from "../nodeCommands"
import { setNodeStyle } from "../styleCommands"
import { moveRootTopic, setRootLayout } from "../rootCommands"
import { createDocumentStore } from "../../../state/documentStore"
import { setDocumentTheme } from "../themeCommands"
import { pasteClipboardContent } from "../clipboardCommands"
import { attachNodeImage } from "../assetCommands"
import { setNodeImageLayout } from "../assetCommands"
import {
  replaceDocumentText,
  setNodeNotes,
  setNodeTags,
  setNodeTasks,
} from "../metadataCommands"

function createStore() {
  return createDocumentStore(
    createMindDocument({
      documentId: "doc-1",
      rootId: "root-1",
    }),
  )
}

describe("document command history", () => {
  it("expands a folded parent and adds its child in one undo step", () => {
    const store = createStore()
    store.getState().execute(setNodeFolded("root-1", true))
    store.getState().execute(
      createNode(createMindNode({ id: "child", parentId: "root-1" })),
    )
    expect(store.getState().document.nodes["root-1"].folded).toBe(false)
    store.getState().undo()
    expect(store.getState().document.nodes.child).toBeUndefined()
    expect(store.getState().document.nodes["root-1"].folded).toBe(true)
  })

  it("edits notes, tags, and task state through undoable commands", () => {
    const store = createStore()

    store.getState().execute(setNodeNotes("root-1", "## 验收记录"))
    store.getState().execute(setNodeTags(["root-1"], ["上线", "重要"]))
    store.getState().execute(
      setNodeTasks(["root-1"], { completed: false }),
    )

    expect(store.getState().document.nodes["root-1"]).toMatchObject({
      notesMarkdown: "## 验收记录",
      tags: ["上线", "重要"],
      task: { completed: false },
    })

    store.getState().undo()
    expect(store.getState().document.nodes["root-1"].task).toBeNull()
  })

  it("replaces searchable document text through command history", () => {
    const store = createStore()
    store.getState().execute(
      setNodeNotes("root-1", "发布前检查发布清单"),
    )

    store.getState().execute(
      replaceDocumentText("发布", "上线", ["root-1"]),
    )

    expect(store.getState().document.nodes["root-1"].notesMarkdown).toBe(
      "上线前检查上线清单",
    )
    store.getState().undo()
    expect(store.getState().document.nodes["root-1"].notesMarkdown).toBe(
      "发布前检查发布清单",
    )
  })

  it("creates a child and moves through undo and redo", () => {
    const store = createStore()

    store.getState().execute(
      createNode(
        createMindNode({
          id: "child-1",
          parentId: "root-1",
          text: "第一个子节点",
        }),
      ),
    )

    expect(store.getState().document.nodes["child-1"]?.parentId).toBe("root-1")
    expect(store.getState()).toMatchObject({
      isDirty: true,
      canUndo: true,
      canRedo: false,
    })

    store.getState().undo()

    expect(store.getState().document.nodes["child-1"]).toBeUndefined()
    expect(store.getState()).toMatchObject({
      isDirty: false,
      canUndo: false,
      canRedo: true,
    })

    store.getState().redo()

    expect(store.getState().document.nodes["child-1"]?.text.plainText).toBe(
      "第一个子节点",
    )
  })

  it("tracks an explicit save point across edits and undo", () => {
    const store = createStore()
    store.getState().execute(editNodeText("root-1", "已保存标题"))
    store.getState().markSaved()

    expect(store.getState().isDirty).toBe(false)

    store.getState().execute(editNodeText("root-1", "未保存标题"))
    expect(store.getState().isDirty).toBe(true)

    store.getState().undo()
    expect(store.getState().document.nodes["root-1"].text.plainText).toBe(
      "已保存标题",
    )
    expect(store.getState().isDirty).toBe(false)
  })

  it("loads an imported document as a new dirty document with fresh history", () => {
    const store = createStore()
    store.getState().execute(editNodeText("root-1", "旧文档编辑"))
    const imported = createMindDocument({
      documentId: "imported-doc",
      rootId: "imported-root",
      title: "导入计划",
    })

    store.getState().loadImportedDocument(imported)

    expect(store.getState()).toMatchObject({
      document: {
        id: "imported-doc",
        title: "导入计划",
      },
      isDirty: true,
      canUndo: false,
      canRedo: false,
    })
    store.getState().undo()
    expect(store.getState().document.id).toBe("imported-doc")
    store.getState().markSaved()
    expect(store.getState().isDirty).toBe(false)
  })

  it("invalidates redo after executing a new command", () => {
    const store = createStore()
    store.getState().execute(editNodeText("root-1", "第一次编辑"))
    store.getState().undo()
    store.getState().execute(editNodeText("root-1", "另一条分支"))

    expect(store.getState().canRedo).toBe(false)
    store.getState().redo()
    expect(store.getState().document.nodes["root-1"].text.plainText).toBe(
      "另一条分支",
    )
  })

  it("deletes a subtree and cleans relations that reference it", () => {
    const store = createStore()
    store.getState().execute(
      createNode(
        createMindNode({
          id: "child",
          parentId: "root-1",
          text: "子节点",
        }),
      ),
    )
    store.getState().execute(
      createNode(
        createMindNode({
          id: "grandchild",
          parentId: "child",
          text: "孙节点",
        }),
      ),
    )
    store.getState().execute(
      createNode(
        createMindNode({
          id: "summary-node",
          text: "总结",
        }),
        {
          nodeId: "summary-node",
          position: { x: 320, y: 240 },
          layout: "right",
        },
      ),
    )
    store.getState().execute(
      createAssociation({
        id: "association",
        sourceNodeId: "root-1",
        targetNodeId: "grandchild",
        label: "关联",
        style: {},
      }),
    )
    store.getState().execute(
      createSummary({
        id: "summary",
        memberNodeIds: ["child", "grandchild"],
        summaryNodeId: "summary-node",
        direction: "right",
        style: {},
      }),
    )

    store.getState().execute(deleteSubtree("child"))

    expect(store.getState().document.nodes.child).toBeUndefined()
    expect(store.getState().document.nodes.grandchild).toBeUndefined()
    expect(store.getState().document.associations).toEqual([])
    expect(store.getState().document.summaries).toEqual([])
  })

  it("rejects reparenting a node below its descendant", () => {
    const store = createStore()
    store.getState().execute(
      createNode(
        createMindNode({
          id: "child",
          parentId: "root-1",
        }),
      ),
    )

    expect(() =>
      store.getState().execute(reparentNode("root-1", "child", 0)),
    ).toThrow(/descendant/i)
  })

  it("applies a style patch to multiple selected nodes", () => {
    const store = createStore()
    store.getState().execute(
      createNode(
        createMindNode({
          id: "child",
          parentId: "root-1",
        }),
      ),
    )

    store.getState().execute(
      setNodeStyle(["root-1", "child"], {
        branchColor: "#43a9cf",
        branchStyle: "curve",
      }),
    )

    expect(store.getState().document.nodes["root-1"].style).toMatchObject({
      branchColor: "#43a9cf",
    })
    expect(store.getState().document.nodes.child.style).toMatchObject({
      branchStyle: "curve",
    })
  })

  it("moves a root topic through an undoable command", () => {
    const store = createStore()

    store.getState().execute(moveRootTopic("root-1", { x: 460, y: 280 }))

    expect(store.getState().document.roots[0].position).toEqual({
      x: 460,
      y: 280,
    })

    store.getState().undo()
    expect(store.getState().document.roots[0].position).toEqual({
      x: 0,
      y: 0,
    })
  })

  it("sets a root branch direction through undoable history", () => {
    const store = createStore()
    store.getState().execute(
      createNode(
        createMindNode({
          id: "child",
          parentId: "root-1",
        }),
      ),
    )

    store.getState().execute(setBranchDirection("child", "right"))
    expect(store.getState().document.nodes.child.branchDirection).toBe("right")

    store.getState().undo()
    expect(store.getState().document.nodes.child.branchDirection).toBeUndefined()
  })

  it("sets a root layout through undoable history", () => {
    const store = createStore()
    store.getState().execute(
      createNode(createMindNode({ id: "child", parentId: "root-1" })),
    )
    store.getState().execute(setBranchDirection("child", "left"))

    store.getState().execute(setRootLayout("root-1", "down"))
    expect(store.getState().document.roots[0].layout).toBe("down")
    expect(store.getState().document.nodes.child.branchDirection).toBeUndefined()

    store.getState().undo()
    expect(store.getState().document.roots[0].layout).toBe("balanced")
    expect(store.getState().document.nodes.child.branchDirection).toBe("left")
  })

  it("switches the document theme without replacing node overrides", () => {
    const store = createStore()
    store.getState().execute(
      setNodeStyle(["root-1"], {
        backgroundColor: "#ffdd73",
        fontWeight: 700,
      }),
    )

    store.getState().execute(
      setDocumentTheme({
        id: "graphite",
        name: "石墨",
        canvasColor: "#24272b",
        rootStyle: {
          backgroundColor: "#f5f3ee",
          color: "#24272b",
        },
        nodeStyle: {
          backgroundColor: "#34383e",
          color: "#f5f3ee",
          branchColor: "#dd6b55",
        },
      }),
    )

    expect(store.getState().document.nodes["root-1"].style).toEqual({
      backgroundColor: "#ffdd73",
      fontWeight: 700,
    })
  })

  it("pastes a hierarchy as one undoable command", () => {
    const store = createStore()

    store.getState().execute(
      pasteClipboardContent([
        createMindNode({
          id: "pasted-parent",
          parentId: "root-1",
          text: "粘贴父节点",
        }),
        createMindNode({
          id: "pasted-child",
          parentId: "pasted-parent",
          text: "粘贴子节点",
        }),
      ]),
    )

    expect(store.getState().document.nodes["pasted-child"].parentId).toBe(
      "pasted-parent",
    )
    store.getState().undo()
    expect(store.getState().document.nodes["pasted-parent"]).toBeUndefined()
    expect(store.getState().document.nodes["pasted-child"]).toBeUndefined()
  })

  it("attaches an embedded image and asset as one undoable command", () => {
    const store = createStore()

    store.getState().execute(
      attachNodeImage(
        "root-1",
        {
          id: "asset-1",
          mediaType: "image/png",
          fileName: "roadmap.png",
          byteLength: 3,
          sha256: "abc123",
        },
        {
          assetId: "asset-1",
          position: "top",
          width: 180,
        },
      ),
    )

    expect(store.getState().document.nodes["root-1"].image).toEqual({
      assetId: "asset-1",
      position: "top",
      width: 180,
    })
    expect(store.getState().document.assets["asset-1"].fileName).toBe(
      "roadmap.png",
    )
    store.getState().undo()
    expect(store.getState().document.nodes["root-1"].image).toBeNull()
    expect(store.getState().document.assets["asset-1"]).toBeUndefined()
  })

  it("changes image layout through undoable history", () => {
    const store = createStore()
    store.getState().execute(
      attachNodeImage(
        "root-1",
        {
          id: "asset-1",
          mediaType: "image/png",
          fileName: "roadmap.png",
          byteLength: 3,
          sha256: "abc123",
        },
        {
          assetId: "asset-1",
          position: "top",
          width: 180,
        },
      ),
    )
    store.getState().markSaved()

    store
      .getState()
      .execute(setNodeImageLayout(["root-1"], { position: "right", width: 220 }))

    expect(store.getState().document.nodes["root-1"].image).toMatchObject({
      position: "right",
      width: 220,
    })
    store.getState().undo()
    expect(store.getState().document.nodes["root-1"].image).toMatchObject({
      position: "top",
      width: 180,
    })
  })

  it("creates a user-authored summary node and relation together", () => {
    const store = createStore()
    const summaryNode = createMindNode({
      id: "summary-node",
      text: "手动总结",
    })

    store.getState().execute(
      createSummaryWithNode(
        summaryNode,
        {
          nodeId: summaryNode.id,
          position: { x: 360, y: 120 },
          layout: "right",
        },
        {
          id: "summary-1",
          memberNodeIds: ["root-1"],
          summaryNodeId: summaryNode.id,
          direction: "right",
          style: {},
        },
      ),
    )

    expect(store.getState().document.nodes["summary-node"].text.plainText).toBe(
      "手动总结",
    )
    expect(store.getState().document.summaries[0].memberNodeIds).toEqual([
      "root-1",
    ])
    store.getState().undo()
    expect(store.getState().document.nodes["summary-node"]).toBeUndefined()
    expect(store.getState().document.summaries).toEqual([])
  })
})
