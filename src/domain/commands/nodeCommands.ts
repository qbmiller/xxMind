import type {
  BranchDirection,
  MindNode,
  RootTopic,
} from "../document/types"
import type { DocumentCommand } from "./command"

export function createNode(
  node: MindNode,
  root?: RootTopic,
): DocumentCommand {
  return {
    type: "node/create",
    node,
    root,
  }
}

export function editNodeText(
  nodeId: string,
  plainText: string,
): DocumentCommand {
  return {
    type: "node/edit-text",
    nodeId,
    plainText,
  }
}

export function deleteSubtree(nodeId: string): DocumentCommand {
  return {
    type: "node/delete-subtree",
    nodeId,
  }
}

export function reparentNode(
  nodeId: string,
  parentId: string,
  order: number,
): DocumentCommand {
  return {
    type: "node/reparent",
    nodeId,
    parentId,
    order,
  }
}

export function setNodeFolded(
  nodeId: string,
  folded: boolean,
): DocumentCommand {
  return {
    type: "node/set-folded",
    nodeId,
    folded,
  }
}

export function setNodesFolded(
  foldedByNodeId: Record<string, boolean>,
): DocumentCommand {
  return {
    type: "node/set-folded-many",
    foldedByNodeId,
  }
}

export function reorderNode(
  nodeId: string,
  order: number,
): DocumentCommand {
  return {
    type: "node/reorder",
    nodeId,
    order,
  }
}

export function setBranchDirection(
  nodeId: string,
  direction: BranchDirection,
): DocumentCommand {
  return {
    type: "node/set-branch-direction",
    nodeId,
    direction,
  }
}
