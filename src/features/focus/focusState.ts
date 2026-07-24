import type {
  MindDocument,
  MindNode,
  RootTopic,
} from "../../domain/document/types"

export interface FocusState {
  focusedNodeId: string
  foldedByNodeId: Record<string, boolean>
  previousFoldedByNodeId: Record<string, boolean>
}

export function createFocusState(
  document: MindDocument,
  focusedNodeId: string,
): FocusState {
  if (!document.nodes[focusedNodeId]) {
    throw new Error(`Node ${focusedNodeId} does not exist`)
  }
  const previousFoldedByNodeId = Object.fromEntries(
    Object.values(document.nodes).map((node) => [node.id, node.folded]),
  )
  return {
    focusedNodeId,
    previousFoldedByNodeId,
    foldedByNodeId: {
      ...previousFoldedByNodeId,
      [focusedNodeId]: false,
    },
  }
}

export function setFocusNodeFolded(
  state: FocusState,
  nodeId: string,
  folded: boolean,
): FocusState {
  return {
    ...state,
    foldedByNodeId: {
      ...state.foldedByNodeId,
      [nodeId]: folded,
    },
  }
}

export function foldSubtree(
  document: MindDocument,
  state: FocusState,
  nodeId: string,
  folded: boolean,
): FocusState {
  const foldedByNodeId = { ...state.foldedByNodeId }
  for (const descendantId of collectSubtreeIds(document, nodeId)) {
    foldedByNodeId[descendantId] = folded
  }
  return { ...state, foldedByNodeId }
}

export function setExpandedDepth(
  document: MindDocument,
  state: FocusState,
  nodeId: string,
  depth: number,
): FocusState {
  const normalizedDepth = Math.max(0, Math.floor(depth))
  const foldedByNodeId = { ...state.foldedByNodeId }
  const queue: Array<{ nodeId: string; depth: number }> = [
    { nodeId, depth: 0 },
  ]

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) {
      break
    }
    foldedByNodeId[current.nodeId] = current.depth >= normalizedDepth
    for (const child of childrenOf(document, current.nodeId)) {
      queue.push({ nodeId: child.id, depth: current.depth + 1 })
    }
  }

  return { ...state, foldedByNodeId }
}

export function createFocusedDocument(
  document: MindDocument,
  state: FocusState | null,
): MindDocument {
  if (!state || !document.nodes[state.focusedNodeId]) {
    return document
  }

  const includedIds = collectSubtreeIds(document, state.focusedNodeId)
  const originalRootIds = new Set(
    document.roots.map((root) => root.nodeId),
  )
  const nodes: Record<string, MindNode> = {}
  for (const nodeId of includedIds) {
    const node = document.nodes[nodeId]
    const focusedRootStyle =
      nodeId === state.focusedNodeId
        ? {
            ...(originalRootIds.has(node.id)
              ? document.theme.rootStyle
              : document.theme.nodeStyle),
            ...node.style,
          }
        : node.style
    nodes[nodeId] = {
      ...structuredClone(node),
      parentId:
        nodeId === state.focusedNodeId ? null : node.parentId,
      folded: state.foldedByNodeId[nodeId] ?? node.folded,
      style: focusedRootStyle,
    }
  }

  const sourceRoot = rootForNode(document, state.focusedNodeId)
  const root: RootTopic = {
    nodeId: state.focusedNodeId,
    position: sourceRoot?.position ?? { x: 0, y: 0 },
    layout: sourceRoot?.layout ?? "right",
  }

  return {
    ...document,
    roots: [root],
    nodes,
    associations: document.associations.filter(
      (association) =>
        includedIds.has(association.sourceNodeId) &&
        includedIds.has(association.targetNodeId),
    ),
    summaries: document.summaries.filter(
      (summary) =>
        includedIds.has(summary.summaryNodeId) &&
        summary.memberNodeIds.every((nodeId) => includedIds.has(nodeId)),
    ),
  }
}

export function collectSubtreeIds(
  document: MindDocument,
  nodeId: string,
): Set<string> {
  if (!document.nodes[nodeId]) {
    return new Set()
  }
  const ids = new Set<string>()
  const stack = [nodeId]
  while (stack.length > 0) {
    const currentId = stack.pop()
    if (!currentId || ids.has(currentId)) {
      continue
    }
    ids.add(currentId)
    for (const child of childrenOf(document, currentId)) {
      stack.push(child.id)
    }
  }
  return ids
}

export function subtreeFoldUpdates(
  document: MindDocument,
  nodeId: string,
  folded: boolean,
): Record<string, boolean> {
  return Object.fromEntries(
    [...collectSubtreeIds(document, nodeId)].map((id) => [id, folded]),
  )
}

export function depthFoldUpdates(
  document: MindDocument,
  nodeId: string,
  depth: number,
): Record<string, boolean> {
  const state = setExpandedDepth(
    document,
    createFocusState(document, nodeId),
    nodeId,
    depth,
  )
  const includedIds = collectSubtreeIds(document, nodeId)
  return Object.fromEntries(
    [...includedIds].map((id) => [id, state.foldedByNodeId[id]]),
  )
}

function childrenOf(document: MindDocument, parentId: string): MindNode[] {
  return Object.values(document.nodes)
    .filter((node) => node.parentId === parentId)
    .sort((left, right) => left.order - right.order)
}

function rootForNode(
  document: MindDocument,
  nodeId: string,
): RootTopic | undefined {
  let currentId: string | null = nodeId
  while (currentId) {
    const node: MindNode | undefined = document.nodes[currentId]
    if (!node) {
      return undefined
    }
    if (node.parentId === null) {
      return document.roots.find((root) => root.nodeId === node.id)
    }
    currentId = node.parentId
  }
  return undefined
}
