import ELK, {
  type ELK as ElkInstance,
  type ElkExtendedEdge,
  type ElkNode,
} from "elkjs/lib/elk-api.js"
import elkWorkerUrl from "elkjs/lib/elk-worker.min.js?url"
import type {
  LayoutDirection,
  MindDocument,
  MindNode,
  RootTopic,
} from "../../domain/document/types"
import type { LayoutEdge, LayoutNode, LayoutResult } from "./types"

let elkInstance: ElkInstance | null = null
const DEFAULT_NODE_HEIGHT = 38
const MIN_NODE_WIDTH = 96
const MAX_NODE_WIDTH = 280
const MAX_IMAGE_WIDTH = 240

export async function layoutMindDocument(
  document: MindDocument,
): Promise<LayoutResult> {
  const result: LayoutResult = { nodes: {}, edges: [] }

  for (const root of document.roots) {
    if (!document.nodes[root.nodeId]) {
      continue
    }
    const rootResult =
      root.layout === "balanced"
        ? await layoutBalancedRoot(document, root)
        : await layoutDirectionalRoot(document, root, root.layout)
    Object.assign(result.nodes, rootResult.nodes)
    result.edges.push(...rootResult.edges)
  }

  return result
}

async function layoutBalancedRoot(
  document: MindDocument,
  root: RootTopic,
): Promise<LayoutResult> {
  const directChildren = childrenOf(document, root.nodeId)
  if (directChildren.length < 2) {
    return layoutDirectionalRoot(
      document,
      root,
      directChildren[0]?.branchDirection ?? "right",
    )
  }

  const rightRoots = new Set(
    directChildren
      .filter(
        (node, index) =>
          node.branchDirection === "right" ||
          (!node.branchDirection && index % 2 === 0),
      )
      .map((node) => node.id),
  )
  const leftRoots = new Set(
    directChildren
      .filter(
        (node, index) =>
          node.branchDirection === "left" ||
          (!node.branchDirection && index % 2 === 1),
      )
      .map((node) => node.id),
  )
  const [right, left] = await Promise.all([
    layoutDirectionalRoot(document, root, "right", rightRoots),
    layoutDirectionalRoot(document, root, "left", leftRoots),
  ])

  return {
    nodes: {
      ...left.nodes,
      ...right.nodes,
      [root.nodeId]: right.nodes[root.nodeId],
    },
    edges: [...right.edges, ...left.edges],
  }
}

async function layoutDirectionalRoot(
  document: MindDocument,
  root: RootTopic,
  direction: Exclude<LayoutDirection, "balanced">,
  includedDirectBranches?: Set<string>,
): Promise<LayoutResult> {
  const elk = await getElk()
  const visibleIds = collectVisibleIds(
    document,
    root.nodeId,
    includedDirectBranches,
  )
  const children: ElkNode[] = []
  const edges: ElkExtendedEdge[] = []

  for (const nodeId of visibleIds) {
    const node = document.nodes[nodeId]
    const size = measureNode(node, nodeId === root.nodeId)
    children.push({
      id: nodeId,
      width: size.width,
      height: size.height,
    })
    if (node.parentId && visibleIds.has(node.parentId)) {
      edges.push({
        id: treeEdgeId(node.parentId, nodeId),
        sources: [node.parentId],
        targets: [nodeId],
      })
    }
  }

  const graph = await elk.layout({
    id: `root-layout-${root.nodeId}-${direction}`,
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": direction === "right" ? "RIGHT" : "LEFT",
      "elk.spacing.nodeNode": "28",
      "elk.layered.spacing.nodeNodeBetweenLayers": "58",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      "elk.edgeRouting": "SPLINES",
    },
    children,
    edges,
  })
  const laidOutRoot = graph.children?.find((node) => node.id === root.nodeId)
  if (!laidOutRoot) {
    return { nodes: {}, edges: [] }
  }

  const offsetX = root.position.x - (laidOutRoot.x ?? 0)
  const offsetY = root.position.y - (laidOutRoot.y ?? 0)
  const nodes: Record<string, LayoutNode> = {}

  for (const node of graph.children ?? []) {
    nodes[node.id] = {
      id: node.id,
      position: {
        x: (node.x ?? 0) + offsetX,
        y: (node.y ?? 0) + offsetY,
      },
      width: node.width ?? MIN_NODE_WIDTH,
      height: node.height ?? DEFAULT_NODE_HEIGHT,
    }
  }

  return {
    nodes,
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.sources[0],
      target: edge.targets[0],
    })),
  }
}

async function getElk(): Promise<ElkInstance> {
  if (elkInstance) {
    return elkInstance
  }

  if (import.meta.env.MODE === "test") {
    const { default: BundledELK } = await import(
      "elkjs/lib/elk.bundled.js"
    )
    elkInstance = new BundledELK()
  } else {
    elkInstance = new ELK({ workerUrl: elkWorkerUrl })
  }

  return elkInstance
}

function collectVisibleIds(
  document: MindDocument,
  rootId: string,
  includedDirectBranches?: Set<string>,
): Set<string> {
  const visible = new Set<string>([rootId])
  const stack = childrenOf(document, rootId)
    .filter(
      (node) =>
        !includedDirectBranches || includedDirectBranches.has(node.id),
    )
    .reverse()

  while (stack.length > 0) {
    const node = stack.pop()
    if (!node) {
      continue
    }
    visible.add(node.id)
    if (!node.folded) {
      stack.push(...childrenOf(document, node.id).reverse())
    }
  }

  return visible
}

function childrenOf(document: MindDocument, parentId: string): MindNode[] {
  return Object.values(document.nodes)
    .filter((node) => node.parentId === parentId)
    .sort((left, right) => left.order - right.order)
}

function measureNode(
  node: MindNode,
  isRoot: boolean,
): { width: number; height: number } {
  const lines = node.text.plainText.split("\n")
  const longestLine = Math.max(...lines.map((line) => line.length), 1)
  const horizontalPadding = isRoot ? 34 : 24
  const width = Math.min(
    MAX_NODE_WIDTH,
    Math.max(MIN_NODE_WIDTH, longestLine * 7.2 + horizontalPadding),
  )
  const height = Math.max(DEFAULT_NODE_HEIGHT, lines.length * 20 + 16)
  if (!node.image) {
    return { width, height }
  }
  const imageWidth = Math.min(
    MAX_IMAGE_WIDTH,
    Math.max(48, node.image.width),
  )
  const imageHeight = imageWidth * 0.6
  if (node.image.position === "top" || node.image.position === "bottom") {
    return {
      width: Math.max(width, imageWidth + 20),
      height: height + imageHeight + 8,
    }
  }
  return {
    width: width + imageWidth + 14,
    height: Math.max(height, imageHeight + 14),
  }
}

function treeEdgeId(source: string, target: string): string {
  return `tree-${source}-${target}`
}
