import type {
  Association,
  MindNode,
  RootTopic,
  SummaryRelation,
} from "../document/types"
import type { DocumentCommand } from "./command"

export function createAssociation(
  association: Association,
): DocumentCommand {
  return {
    type: "relation/create-association",
    association,
  }
}

export function createSummary(summary: SummaryRelation): DocumentCommand {
  return {
    type: "relation/create-summary",
    summary,
  }
}

export function createSummaryWithNode(
  node: MindNode,
  root: RootTopic,
  summary: SummaryRelation,
): DocumentCommand {
  return {
    type: "relation/create-summary-with-node",
    node,
    root,
    summary,
  }
}
