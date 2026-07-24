import { describe, expect, it } from "vitest"
import type { SummaryRelation } from "../../../domain/document/types"
import type { LayoutResult } from "../../layout/types"
import { calculateSummaryGeometry } from "../summaryGeometry"

const summary: SummaryRelation = {
  id: "summary-1",
  memberNodeIds: ["branch-a", "branch-b"],
  summaryNodeId: "summary-node",
  direction: "right",
  style: {},
}

function createLayout(branchBY: number): LayoutResult {
  return {
    nodes: {
      "branch-a": {
        id: "branch-a",
        position: { x: 0, y: 10 },
        width: 100,
        height: 40,
      },
      "branch-b": {
        id: "branch-b",
        position: { x: 300, y: branchBY },
        width: 140,
        height: 60,
      },
      "summary-node": {
        id: "summary-node",
        position: { x: 520, y: 110 },
        width: 120,
        height: 40,
      },
    },
    edges: [],
  }
}

describe("summary geometry", () => {
  it("bounds arbitrary member IDs across roots", () => {
    const geometry = calculateSummaryGeometry(summary, createLayout(200))

    expect(geometry).toMatchObject({
      bounds: { left: 0, top: 10, right: 440, bottom: 260 },
      connector: {
        from: { x: 464, y: 135 },
        to: { x: 520, y: 130 },
      },
    })
  })

  it("updates the summary boundary when layout positions change", () => {
    const first = calculateSummaryGeometry(summary, createLayout(200))
    const moved = calculateSummaryGeometry(summary, createLayout(400))

    expect(first?.bounds.bottom).toBe(260)
    expect(moved?.bounds.bottom).toBe(460)
    expect(moved?.bracketPath).not.toBe(first?.bracketPath)
  })
})
