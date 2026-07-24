import type { DocumentCommand } from "./command"

export function moveRootTopic(
  nodeId: string,
  position: { x: number; y: number },
): DocumentCommand {
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    throw new Error("Root position must contain finite coordinates")
  }
  return {
    type: "root/move",
    nodeId,
    position,
  }
}
