import {
  createNode,
  deleteSubtree,
  reparentNode,
  setNodeFolded,
} from "../../domain/commands/nodeCommands"
import type { DocumentCommand } from "../../domain/commands/command"
import { createMindNode } from "../../domain/document/factory"
import type { MindDocument, MindNode } from "../../domain/document/types"

export interface KeyboardInput {
  key: string
  shiftKey?: boolean
}

export interface EditorKeyboardAction {
  handled: boolean
  command?: DocumentCommand
  selectNodeId?: string
  startEditing?: boolean
}

export function resolveKeyboardAction(
  document: MindDocument,
  selectedNodeId: string,
  input: KeyboardInput,
  createId: () => string = () => crypto.randomUUID(),
): EditorKeyboardAction {
  const selected = document.nodes[selectedNodeId]
  if (!selected) {
    return { handled: false }
  }

  if (input.key === "Enter") {
    return createSiblingAction(document, selected, createId())
  }
  if (input.key === "Delete" || input.key === "Backspace") {
    if (selected.parentId) {
      return {
        handled: true,
        command: deleteSubtree(selected.id),
        selectNodeId: selected.parentId,
      }
    }
    const remainingRoot = document.roots.find(
      (root) => root.nodeId !== selected.id,
    )
    return remainingRoot
      ? {
          handled: true,
          command: deleteSubtree(selected.id),
          selectNodeId: remainingRoot.nodeId,
        }
      : { handled: false }
  }
  if (input.key === "Tab" && input.shiftKey) {
    return promoteAction(document, selected)
  }
  if (input.key === "Tab") {
    const nodeId = createId()
    return {
      handled: true,
      command: createNode(
        createMindNode({
          id: nodeId,
          parentId: selected.id,
          order: orderedChildren(document, selected.id).length,
          text: "新主题",
        }),
      ),
      selectNodeId: nodeId,
      startEditing: true,
    }
  }
  if (input.key === " " || input.key === "Space") {
    return {
      handled: true,
      command: setNodeFolded(selected.id, !selected.folded),
      selectNodeId: selected.id,
    }
  }
  if (input.key === "ArrowLeft") {
    return selectionAction(selected.parentId ?? selected.id)
  }
  if (input.key === "ArrowRight") {
    return selectionAction(
      orderedChildren(document, selected.id)[0]?.id ?? selected.id,
    )
  }
  if (input.key === "ArrowUp" || input.key === "ArrowDown") {
    const siblings = siblingNodes(document, selected)
    const currentIndex = siblings.findIndex((node) => node.id === selected.id)
    const offset = input.key === "ArrowUp" ? -1 : 1
    const nextIndex = Math.max(
      0,
      Math.min(siblings.length - 1, currentIndex + offset),
    )
    return selectionAction(siblings[nextIndex]?.id ?? selected.id)
  }

  return { handled: false }
}

function createSiblingAction(
  document: MindDocument,
  selected: MindNode,
  nodeId: string,
): EditorKeyboardAction {
  if (selected.parentId) {
    return {
      handled: true,
      command: createNode(
        createMindNode({
          id: nodeId,
          parentId: selected.parentId,
          order: selected.order + 1,
          text: "新主题",
        }),
      ),
      selectNodeId: nodeId,
      startEditing: true,
    }
  }

  const selectedRoot = document.roots.find(
    (root) => root.nodeId === selected.id,
  )
  if (!selectedRoot) {
    return { handled: false }
  }
  return {
    handled: true,
    command: createNode(
      createMindNode({
        id: nodeId,
        order: document.roots.length,
        text: "新主题",
      }),
      {
        nodeId,
        position: {
          x: selectedRoot.position.x + 80,
          y: selectedRoot.position.y + 80,
        },
        layout: selectedRoot.layout,
      },
    ),
    selectNodeId: nodeId,
    startEditing: true,
  }
}

function promoteAction(
  document: MindDocument,
  selected: MindNode,
): EditorKeyboardAction {
  const parent = selected.parentId
    ? document.nodes[selected.parentId]
    : undefined
  if (!parent?.parentId) {
    return { handled: true, selectNodeId: selected.id }
  }
  return {
    handled: true,
    command: reparentNode(selected.id, parent.parentId, parent.order + 1),
    selectNodeId: selected.id,
  }
}

function selectionAction(nodeId: string): EditorKeyboardAction {
  return {
    handled: true,
    selectNodeId: nodeId,
  }
}

function siblingNodes(
  document: MindDocument,
  selected: MindNode,
): MindNode[] {
  if (selected.parentId) {
    return orderedChildren(document, selected.parentId)
  }
  return document.roots
    .map((root) => document.nodes[root.nodeId])
    .filter((node): node is MindNode => node !== undefined)
}

function orderedChildren(document: MindDocument, parentId: string): MindNode[] {
  return Object.values(document.nodes)
    .filter((node) => node.parentId === parentId)
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
}
