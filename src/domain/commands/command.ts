import type {
  Association,
  AssetRecord,
  BranchDirection,
  DocumentTheme,
  MindDocument,
  MindNode,
  NodeStyle,
  NodeImage,
  RootTopic,
  SummaryRelation,
  LayoutDirection,
} from "../document/types"
import { replaceDocumentSearchText } from "../document/textReplacement"

export type DocumentCommand =
  | {
      type: "node/create"
      node: MindNode
      root?: RootTopic
    }
  | {
      type: "node/edit-text"
      nodeId: string
      plainText: string
    }
  | {
      type: "node/delete-subtree"
      nodeId: string
    }
  | {
      type: "node/reparent"
      nodeId: string
      parentId: string
      order: number
    }
  | {
      type: "node/set-folded"
      nodeId: string
      folded: boolean
    }
  | {
      type: "node/set-folded-many"
      foldedByNodeId: Record<string, boolean>
    }
  | {
      type: "node/set-notes"
      nodeId: string
      notesMarkdown: string
    }
  | {
      type: "node/set-tags"
      nodeIds: string[]
      tags: string[]
    }
  | {
      type: "node/set-tags-many"
      tagsByNodeId: Record<string, string[]>
    }
  | {
      type: "node/set-task"
      nodeIds: string[]
      task: MindNode["task"]
    }
  | {
      type: "node/reorder"
      nodeId: string
      order: number
    }
  | {
      type: "node/set-branch-direction"
      nodeId: string
      direction: BranchDirection
    }
  | {
      type: "node/set-style"
      nodeIds: string[]
      patch: NodeStyle
    }
  | {
      type: "root/move"
      nodeId: string
      position: { x: number; y: number }
    }
  | {
      type: "root/set-layout"
      nodeId: string
      layout: LayoutDirection
    }
  | {
      type: "document/set-theme"
      theme: DocumentTheme
    }
  | {
      type: "document/replace-text"
      query: string
      replacement: string
      nodeIds?: string[]
    }
  | {
      type: "clipboard/paste"
      nodes: MindNode[]
      associations: Association[]
      summaries: SummaryRelation[]
    }
  | {
      type: "asset/attach-image"
      nodeId: string
      asset: AssetRecord
      image: NodeImage
    }
  | {
      type: "asset/set-image-layout"
      nodeIds: string[]
      patch: Partial<Pick<NodeImage, "position" | "width">>
    }
  | {
      type: "relation/create-association"
      association: Association
    }
  | {
      type: "relation/create-summary"
      summary: SummaryRelation
    }
  | {
      type: "relation/create-summary-with-node"
      node: MindNode
      root: RootTopic
      summary: SummaryRelation
    }

export function applyDocumentCommand(
  current: MindDocument,
  command: DocumentCommand,
): MindDocument {
  const document = structuredClone(current)

  switch (command.type) {
    case "node/create":
      applyCreateNode(document, command.node, command.root)
      return document
    case "node/edit-text":
      requireNode(document, command.nodeId).text = {
        plainText: command.plainText,
        marks: [],
      }
      return document
    case "node/delete-subtree":
      applyDeleteSubtree(document, command.nodeId)
      return document
    case "node/reparent":
      applyReparent(document, command.nodeId, command.parentId, command.order)
      return document
    case "node/set-folded":
      requireNode(document, command.nodeId).folded = command.folded
      return document
    case "node/set-folded-many":
      for (const [nodeId, folded] of Object.entries(
        command.foldedByNodeId,
      )) {
        requireNode(document, nodeId).folded = folded
      }
      return document
    case "node/set-notes":
      requireNode(document, command.nodeId).notesMarkdown =
        command.notesMarkdown
      return document
    case "node/set-tags":
      for (const nodeId of command.nodeIds) {
        requireNode(document, nodeId).tags = [...command.tags]
      }
      return document
    case "node/set-tags-many":
      for (const [nodeId, tags] of Object.entries(
        command.tagsByNodeId,
      )) {
        requireNode(document, nodeId).tags = [...tags]
      }
      return document
    case "node/set-task":
      for (const nodeId of command.nodeIds) {
        requireNode(document, nodeId).task = command.task
          ? { ...command.task }
          : null
      }
      return document
    case "node/reorder":
      applyReorder(document, command.nodeId, command.order)
      return document
    case "node/set-branch-direction":
      applySetBranchDirection(document, command.nodeId, command.direction)
      return document
    case "node/set-style":
      for (const nodeId of command.nodeIds) {
        const node = requireNode(document, nodeId)
        node.style = { ...node.style, ...command.patch }
      }
      return document
    case "root/move": {
      const root = document.roots.find(
        (candidate) => candidate.nodeId === command.nodeId,
      )
      if (!root) {
        throw new Error(`Root ${command.nodeId} does not exist`)
      }
      root.position = command.position
      return document
    }
    case "root/set-layout": {
      const root = document.roots.find(
        (candidate) => candidate.nodeId === command.nodeId,
      )
      if (!root) {
        throw new Error(`Root ${command.nodeId} does not exist`)
      }
      root.layout = command.layout
      for (const node of Object.values(document.nodes)) {
        if (node.parentId === root.nodeId) {
          delete node.branchDirection
        }
      }
      return document
    }
    case "document/set-theme":
      document.theme = structuredClone(command.theme)
      return document
    case "document/replace-text":
      return replaceDocumentSearchText(
        document,
        command.query,
        command.replacement,
        command.nodeIds,
      )
    case "clipboard/paste":
      applyPaste(
        document,
        command.nodes,
        command.associations,
        command.summaries,
      )
      return document
    case "asset/attach-image": {
      const node = requireNode(document, command.nodeId)
      if (command.image.assetId !== command.asset.id) {
        throw new Error("Node image must reference the attached asset")
      }
      const existingAsset = document.assets[command.asset.id]
      if (existingAsset && existingAsset.sha256 !== command.asset.sha256) {
        throw new Error(`Asset ${command.asset.id} already exists with different bytes`)
      }
      document.assets[command.asset.id] = structuredClone(command.asset)
      node.image = structuredClone(command.image)
      return document
    }
    case "asset/set-image-layout":
      if (
        command.patch.width !== undefined &&
        (!Number.isFinite(command.patch.width) || command.patch.width <= 0)
      ) {
        throw new Error("Image width must be a positive number")
      }
      for (const nodeId of command.nodeIds) {
        const node = requireNode(document, nodeId)
        if (!node.image) {
          throw new Error(`Node ${nodeId} does not contain an image`)
        }
        node.image = { ...node.image, ...command.patch }
      }
      return document
    case "relation/create-association":
      requireNode(document, command.association.sourceNodeId)
      requireNode(document, command.association.targetNodeId)
      requireUnusedRelationId(document, command.association.id)
      document.associations.push(command.association)
      return document
    case "relation/create-summary":
      requireNode(document, command.summary.summaryNodeId)
      for (const nodeId of command.summary.memberNodeIds) {
        requireNode(document, nodeId)
      }
      requireUnusedRelationId(document, command.summary.id)
      document.summaries.push(command.summary)
      return document
    case "relation/create-summary-with-node":
      if (command.summary.summaryNodeId !== command.node.id) {
        throw new Error("Summary relation must reference its new summary node")
      }
      for (const nodeId of command.summary.memberNodeIds) {
        requireNode(document, nodeId)
      }
      requireUnusedRelationId(document, command.summary.id)
      applyCreateNode(document, command.node, command.root)
      document.summaries.push(structuredClone(command.summary))
      return document
  }
}

function applySetBranchDirection(
  document: MindDocument,
  nodeId: string,
  direction: BranchDirection,
): void {
  const node = requireNode(document, nodeId)
  const root = document.roots.find((root) => root.nodeId === node.parentId)
  if (!root) {
    throw new Error("Only a direct child of a root can have a branch direction")
  }
  const targetLayout = isVerticalDirection(direction)
    ? "vertical-balanced"
    : "balanced"
  if (root.layout !== targetLayout) {
    const previousDirection = uniformLayoutDirection(root.layout)
    for (const sibling of Object.values(document.nodes)) {
      if (
        sibling.parentId === root.nodeId &&
        !sibling.branchDirection &&
        previousDirection
      ) {
        sibling.branchDirection = previousDirection
      }
    }
    root.layout = targetLayout
  }
  node.branchDirection = direction
}

function isVerticalDirection(direction: BranchDirection): boolean {
  return direction === "up" || direction === "down"
}

function uniformLayoutDirection(
  layout: LayoutDirection,
): BranchDirection | undefined {
  return layout === "left" || layout === "right" || layout === "down"
    ? layout
    : undefined
}

function applyCreateNode(
  document: MindDocument,
  inputNode: MindNode,
  root?: RootTopic,
): void {
  if (document.nodes[inputNode.id]) {
    throw new Error(`Node ${inputNode.id} already exists`)
  }

  const node = structuredClone(inputNode)
  if (node.parentId === null) {
    if (!root || root.nodeId !== node.id) {
      throw new Error("A root descriptor is required when creating a root node")
    }
    document.nodes[node.id] = node
    document.roots.push(structuredClone(root))
    return
  }

  requireNode(document, node.parentId).folded = false
  const siblings = childrenOf(document, node.parentId)
  const insertionOrder = clampOrder(node.order, siblings.length)

  for (const sibling of siblings) {
    if (sibling.order >= insertionOrder) {
      sibling.order += 1
    }
  }

  node.order = insertionOrder
  document.nodes[node.id] = node
}

function applyDeleteSubtree(document: MindDocument, nodeId: string): void {
  requireNode(document, nodeId)
  const deletedIds = new Set<string>([nodeId])
  let foundNewNode = true

  while (foundNewNode) {
    foundNewNode = false
    for (const node of Object.values(document.nodes)) {
      if (
        node.parentId &&
        deletedIds.has(node.parentId) &&
        !deletedIds.has(node.id)
      ) {
        deletedIds.add(node.id)
        foundNewNode = true
      }
    }
  }

  const affectedParents = new Set<string>()
  for (const deletedId of deletedIds) {
    const parentId = document.nodes[deletedId]?.parentId
    if (parentId && !deletedIds.has(parentId)) {
      affectedParents.add(parentId)
    }
    delete document.nodes[deletedId]
  }

  document.roots = document.roots.filter(
    (root) => !deletedIds.has(root.nodeId),
  )
  document.associations = document.associations.filter(
    (association) =>
      !deletedIds.has(association.sourceNodeId) &&
      !deletedIds.has(association.targetNodeId),
  )
  document.summaries = document.summaries.flatMap((summary) => {
    if (deletedIds.has(summary.summaryNodeId)) {
      return []
    }
    const remainingMembers = summary.memberNodeIds.filter(
      (memberId) => !deletedIds.has(memberId),
    )
    return remainingMembers.length === 0
      ? []
      : [{ ...summary, memberNodeIds: remainingMembers }]
  })

  for (const parentId of affectedParents) {
    normalizeChildren(document, parentId)
  }
}

function applyReparent(
  document: MindDocument,
  nodeId: string,
  parentId: string,
  requestedOrder: number,
): void {
  const node = requireNode(document, nodeId)
  requireNode(document, parentId)

  let ancestorId: string | null = parentId
  while (ancestorId) {
    if (ancestorId === nodeId) {
      throw new Error(`Cannot reparent node ${nodeId} below its descendant`)
    }
    ancestorId = document.nodes[ancestorId]?.parentId ?? null
  }

  const oldParentId = node.parentId
  document.roots = document.roots.filter((root) => root.nodeId !== nodeId)
  node.parentId = parentId
  node.order = requestedOrder

  if (oldParentId) {
    normalizeChildren(document, oldParentId)
  }

  const siblings = childrenOf(document, parentId)
    .filter((sibling) => sibling.id !== nodeId)
    .sort((left, right) => left.order - right.order)
  const insertionOrder = clampOrder(requestedOrder, siblings.length)
  siblings.splice(insertionOrder, 0, node)
  siblings.forEach((sibling, order) => {
    sibling.order = order
  })
}

function applyReorder(
  document: MindDocument,
  nodeId: string,
  requestedOrder: number,
): void {
  const node = requireNode(document, nodeId)
  if (!Number.isInteger(requestedOrder) || requestedOrder < 0) {
    throw new Error(`Node order must be a non-negative integer: ${requestedOrder}`)
  }

  if (node.parentId === null) {
    const roots = [...document.roots]
    const currentIndex = roots.findIndex((root) => root.nodeId === nodeId)
    if (currentIndex < 0) {
      throw new Error(`Root ${nodeId} does not exist`)
    }
    const [root] = roots.splice(currentIndex, 1)
    roots.splice(Math.min(requestedOrder, roots.length), 0, root)
    document.roots = roots
    roots.forEach((item, order) => {
      document.nodes[item.nodeId].order = order
    })
    return
  }

  const siblings = childrenOf(document, node.parentId).sort(
    (left, right) => left.order - right.order,
  )
  const currentIndex = siblings.findIndex((sibling) => sibling.id === nodeId)
  siblings.splice(currentIndex, 1)
  siblings.splice(Math.min(requestedOrder, siblings.length), 0, node)
  siblings.forEach((sibling, order) => {
    sibling.order = order
  })
}

function requireNode(document: MindDocument, nodeId: string): MindNode {
  const node = document.nodes[nodeId]
  if (!node) {
    throw new Error(`Node ${nodeId} does not exist`)
  }
  return node
}

function childrenOf(document: MindDocument, parentId: string): MindNode[] {
  return Object.values(document.nodes).filter(
    (node) => node.parentId === parentId,
  )
}

function normalizeChildren(document: MindDocument, parentId: string): void {
  childrenOf(document, parentId)
    .sort((left, right) => left.order - right.order)
    .forEach((node, order) => {
      node.order = order
    })
}

function clampOrder(order: number, siblingCount: number): number {
  if (!Number.isInteger(order) || order < 0) {
    throw new Error(`Node order must be a non-negative integer: ${order}`)
  }
  return Math.min(order, siblingCount)
}

function requireUnusedRelationId(
  document: MindDocument,
  relationId: string,
): void {
  if (
    document.associations.some((relation) => relation.id === relationId) ||
    document.summaries.some((relation) => relation.id === relationId)
  ) {
    throw new Error(`Relation ${relationId} already exists`)
  }
}

function applyPaste(
  document: MindDocument,
  nodes: MindNode[],
  associations: Association[],
  summaries: SummaryRelation[],
): void {
  const pastedIds = new Set<string>()
  for (const node of nodes) {
    if (document.nodes[node.id] || pastedIds.has(node.id)) {
      throw new Error(`Node ${node.id} already exists`)
    }
    pastedIds.add(node.id)
  }

  const pending = nodes.map((node) => structuredClone(node))
  while (pending.length > 0) {
    const readyIndex = pending.findIndex(
      (node) => node.parentId !== null && document.nodes[node.parentId],
    )
    if (readyIndex < 0) {
      throw new Error("Pasted hierarchy contains a missing or cyclic parent")
    }
    const [ready] = pending.splice(readyIndex, 1)
    applyCreateNode(document, ready)
  }

  for (const association of associations) {
    requireNode(document, association.sourceNodeId)
    requireNode(document, association.targetNodeId)
    requireUnusedRelationId(document, association.id)
    document.associations.push(structuredClone(association))
  }
  for (const summary of summaries) {
    requireNode(document, summary.summaryNodeId)
    for (const nodeId of summary.memberNodeIds) {
      requireNode(document, nodeId)
    }
    requireUnusedRelationId(document, summary.id)
    document.summaries.push(structuredClone(summary))
  }
}
