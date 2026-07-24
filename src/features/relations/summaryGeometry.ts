import type { SummaryRelation } from "../../domain/document/types"
import type { LayoutNode, LayoutResult } from "../layout/types"

interface Point {
  x: number
  y: number
}

interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}

export interface SummaryGeometry {
  bounds: Bounds
  bracketPath: string
  connector: {
    from: Point
    to: Point
  }
}

const SUMMARY_GAP = 24
const BRACKET_HOOK = 12

export function calculateSummaryGeometry(
  summary: SummaryRelation,
  layout: LayoutResult,
): SummaryGeometry | null {
  const members = summary.memberNodeIds
    .map((nodeId) => layout.nodes[nodeId])
    .filter((node): node is LayoutNode => node !== undefined)
  const summaryNode = layout.nodes[summary.summaryNodeId]
  if (members.length === 0 || !summaryNode) {
    return null
  }

  const bounds = memberBounds(members)
  const summaryCenter = centerOf(summaryNode)

  switch (summary.direction) {
    case "right": {
      const x = bounds.right + SUMMARY_GAP
      const middleY = (bounds.top + bounds.bottom) / 2
      return {
        bounds,
        bracketPath: `M ${x - BRACKET_HOOK} ${bounds.top} H ${x} V ${bounds.bottom} H ${x - BRACKET_HOOK}`,
        connector: {
          from: { x, y: middleY },
          to: { x: summaryNode.position.x, y: summaryCenter.y },
        },
      }
    }
    case "left": {
      const x = bounds.left - SUMMARY_GAP
      const middleY = (bounds.top + bounds.bottom) / 2
      return {
        bounds,
        bracketPath: `M ${x + BRACKET_HOOK} ${bounds.top} H ${x} V ${bounds.bottom} H ${x + BRACKET_HOOK}`,
        connector: {
          from: { x, y: middleY },
          to: {
            x: summaryNode.position.x + summaryNode.width,
            y: summaryCenter.y,
          },
        },
      }
    }
    case "top": {
      const y = bounds.top - SUMMARY_GAP
      const middleX = (bounds.left + bounds.right) / 2
      return {
        bounds,
        bracketPath: `M ${bounds.left} ${y + BRACKET_HOOK} V ${y} H ${bounds.right} V ${y + BRACKET_HOOK}`,
        connector: {
          from: { x: middleX, y },
          to: {
            x: summaryCenter.x,
            y: summaryNode.position.y + summaryNode.height,
          },
        },
      }
    }
    case "bottom": {
      const y = bounds.bottom + SUMMARY_GAP
      const middleX = (bounds.left + bounds.right) / 2
      return {
        bounds,
        bracketPath: `M ${bounds.left} ${y - BRACKET_HOOK} V ${y} H ${bounds.right} V ${y - BRACKET_HOOK}`,
        connector: {
          from: { x: middleX, y },
          to: { x: summaryCenter.x, y: summaryNode.position.y },
        },
      }
    }
  }
}

function memberBounds(nodes: LayoutNode[]): Bounds {
  let left = Number.POSITIVE_INFINITY
  let top = Number.POSITIVE_INFINITY
  let right = Number.NEGATIVE_INFINITY
  let bottom = Number.NEGATIVE_INFINITY
  for (const node of nodes) {
    left = Math.min(left, node.position.x)
    top = Math.min(top, node.position.y)
    right = Math.max(right, node.position.x + node.width)
    bottom = Math.max(bottom, node.position.y + node.height)
  }
  return { left, top, right, bottom }
}

function centerOf(node: LayoutNode): Point {
  return {
    x: node.position.x + node.width / 2,
    y: node.position.y + node.height / 2,
  }
}
