import type { MindDocument } from "./types"

export type InvariantCode =
  | "node-key-mismatch"
  | "missing-root"
  | "root-has-parent"
  | "missing-parent"
  | "invalid-branch-direction"
  | "hierarchy-cycle"
  | "duplicate-sibling-order"
  | "missing-asset"
  | "missing-association-node"
  | "missing-summary-node"

export interface InvariantViolation {
  code: InvariantCode
  message: string
  nodeId?: string
  relationId?: string
}

export function validateDocumentInvariants(
  document: MindDocument,
): InvariantViolation[] {
  const violations: InvariantViolation[] = []
  const rootIds = new Set(document.roots.map((root) => root.nodeId))

  for (const [nodeKey, node] of Object.entries(document.nodes)) {
    if (nodeKey !== node.id) {
      violations.push({
        code: "node-key-mismatch",
        nodeId: node.id,
        message: `Node key ${nodeKey} does not match node id ${node.id}`,
      })
    }

    if (node.parentId && !document.nodes[node.parentId]) {
      violations.push({
        code: "missing-parent",
        nodeId: node.id,
        message: `Node ${node.id} references missing parent ${node.parentId}`,
      })
    }

    if (
      node.branchDirection &&
      (!node.parentId || !rootIds.has(node.parentId))
    ) {
      violations.push({
        code: "invalid-branch-direction",
        nodeId: node.id,
        message: `Node ${node.id} has a branch direction but is not a direct child of a root`,
      })
    }

    if (node.image && !document.assets[node.image.assetId]) {
      violations.push({
        code: "missing-asset",
        nodeId: node.id,
        message: `Node ${node.id} references missing asset ${node.image.assetId}`,
      })
    }
  }

  for (const root of document.roots) {
    const rootNode = document.nodes[root.nodeId]
    if (!rootNode) {
      violations.push({
        code: "missing-root",
        nodeId: root.nodeId,
        message: `Root ${root.nodeId} does not exist`,
      })
    } else if (rootNode.parentId !== null) {
      violations.push({
        code: "root-has-parent",
        nodeId: root.nodeId,
        message: `Root ${root.nodeId} must not have a parent`,
      })
    }
  }

  const siblingOrders = new Map<string, Set<number>>()
  for (const node of Object.values(document.nodes)) {
    const owner = node.parentId ?? "__roots__"
    const orders = siblingOrders.get(owner) ?? new Set<number>()
    if (orders.has(node.order) && !rootIds.has(node.id)) {
      violations.push({
        code: "duplicate-sibling-order",
        nodeId: node.id,
        message: `Sibling order ${node.order} is duplicated under ${owner}`,
      })
    }
    orders.add(node.order)
    siblingOrders.set(owner, orders)
  }

  const cycleMembers = findCycleMembers(document)
  if (cycleMembers.length > 0) {
    violations.push({
      code: "hierarchy-cycle",
      nodeId: cycleMembers[0],
      message: `Hierarchy cycle detected: ${cycleMembers.join(" -> ")}`,
    })
  }

  for (const association of document.associations) {
    if (
      !document.nodes[association.sourceNodeId] ||
      !document.nodes[association.targetNodeId]
    ) {
      violations.push({
        code: "missing-association-node",
        relationId: association.id,
        message: `Association ${association.id} references a missing node`,
      })
    }
  }

  for (const summary of document.summaries) {
    if (
      !document.nodes[summary.summaryNodeId] ||
      summary.memberNodeIds.some((nodeId) => !document.nodes[nodeId])
    ) {
      violations.push({
        code: "missing-summary-node",
        relationId: summary.id,
        message: `Summary ${summary.id} references a missing node`,
      })
    }
  }

  return violations
}

function findCycleMembers(document: MindDocument): string[] {
  const visited = new Set<string>()

  for (const nodeId of Object.keys(document.nodes)) {
    if (visited.has(nodeId)) {
      continue
    }

    const path: string[] = []
    const pathIndexes = new Map<string, number>()
    let currentId: string | null = nodeId

    while (currentId && document.nodes[currentId] && !visited.has(currentId)) {
      const cycleStart = pathIndexes.get(currentId)
      if (cycleStart !== undefined) {
        return [...path.slice(cycleStart), currentId]
      }

      pathIndexes.set(currentId, path.length)
      path.push(currentId)
      currentId = document.nodes[currentId].parentId
    }

    for (const id of path) {
      visited.add(id)
    }
  }

  return []
}
