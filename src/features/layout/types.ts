import type { BranchDirection, MindDocument } from "../../domain/document/types"

export interface LayoutNode {
  id: string
  position: { x: number; y: number }
  width: number
  height: number
}

export interface LayoutEdge {
  id: string
  source: string
  target: string
  direction?: BranchDirection
}

export interface LayoutResult {
  nodes: Record<string, LayoutNode>
  edges: LayoutEdge[]
}

export type LayoutDocument = (document: MindDocument) => Promise<LayoutResult>

export interface LayoutWorkerRequest {
  requestId: number
  document: MindDocument
}

export interface LayoutWorkerResponse {
  requestId: number
  result?: LayoutResult
  error?: string
}
