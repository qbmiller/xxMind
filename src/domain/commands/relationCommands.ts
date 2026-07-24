import type {
  Association,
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
