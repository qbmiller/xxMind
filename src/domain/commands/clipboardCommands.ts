import type {
  Association,
  MindNode,
  SummaryRelation,
} from "../document/types"
import type { DocumentCommand } from "./command"

export function pasteClipboardContent(
  nodes: MindNode[],
  associations: Association[] = [],
  summaries: SummaryRelation[] = [],
): DocumentCommand {
  if (nodes.length === 0) {
    throw new Error("Clipboard content must contain at least one node")
  }
  return {
    type: "clipboard/paste",
    nodes,
    associations,
    summaries,
  }
}
