import type {
  AssetRecord,
  NodeImage,
} from "../document/types"
import type { DocumentCommand } from "./command"

export function attachNodeImage(
  nodeId: string,
  asset: AssetRecord,
  image: NodeImage,
): DocumentCommand {
  return {
    type: "asset/attach-image",
    nodeId,
    asset,
    image,
  }
}

export function setNodeImageLayout(
  nodeIds: string[],
  patch: Partial<Pick<NodeImage, "position" | "width">>,
): DocumentCommand {
  return {
    type: "asset/set-image-layout",
    nodeIds,
    patch,
  }
}
