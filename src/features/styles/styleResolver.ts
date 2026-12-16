import type {
  MindDocument,
  NodeStyle,
} from "../../domain/document/types"

export const builtInNodeDefaults: Readonly<NodeStyle> = {
  shape: "rounded-rectangle",
  color: "#4f555e",
  backgroundColor: "transparent",
  borderColor: "#d9dde4",
  fontFamily: "system-ui",
  fontSize: 13,
  fontWeight: 400,
  textAlign: "center",
  wrapText: true,
  branchColor: "#55b5dc",
  branchWidth: 2,
  branchStyle: "curve",
  branchDash: [],
}

const builtInRootDefaults: Readonly<NodeStyle> = {
  ...builtInNodeDefaults,
  shape: "rounded-rectangle",
  color: "#383c43",
  backgroundColor: "#ffffff",
  fontWeight: 650,
}

export function resolveNodeStyle(
  document: MindDocument,
  nodeId: string,
  branchOverride: NodeStyle = {},
): NodeStyle {
  const node = document.nodes[nodeId]
  if (!node) {
    throw new Error(`Node ${nodeId} does not exist`)
  }
  const isRoot = document.roots.some((root) => root.nodeId === nodeId)
  return {
    ...(isRoot ? builtInRootDefaults : builtInNodeDefaults),
    ...(isRoot ? document.theme.rootStyle : document.theme.nodeStyle),
    ...branchOverride,
    ...node.style,
  }
}

export function resolveBranchEdgeType(
  branchStyle: NonNullable<NodeStyle["branchStyle"]>,
): "default" | "smoothstep" | "straight" {
  switch (branchStyle) {
    case "curve":
      return "default"
    case "elbow":
      return "smoothstep"
    case "straight":
      return "straight"
  }
}
