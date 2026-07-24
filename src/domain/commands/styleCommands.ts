import type { NodeStyle } from "../document/types"
import type { DocumentCommand } from "./command"

export function setNodeStyle(
  nodeIds: string[],
  patch: NodeStyle,
): DocumentCommand {
  if (nodeIds.length === 0) {
    throw new Error("At least one node is required for a style command")
  }
  return {
    type: "node/set-style",
    nodeIds,
    patch,
  }
}
