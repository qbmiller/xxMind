export type LayoutDirection =
  | "right"
  | "left"
  | "balanced"
  | "down"
  | "vertical-balanced"
export type BranchDirection = "right" | "left" | "down" | "up"
export type SummaryDirection = "left" | "right" | "top" | "bottom"
export type ImagePosition = "top" | "bottom" | "left" | "right"

export interface TextMark {
  from: number
  to: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  href?: string
}

export interface NodeText {
  plainText: string
  marks: TextMark[]
}

export interface NodeStyle {
  shape?: "rounded-rectangle" | "rectangle" | "ellipse"
  color?: string
  backgroundColor?: string
  borderColor?: string
  fontFamily?: string
  fontSize?: number
  fontWeight?: number
  textAlign?: "left" | "center" | "right"
  width?: number
  wrapText?: boolean
  branchColor?: string
  branchWidth?: number
  branchStyle?: "curve" | "elbow" | "straight"
  branchDash?: number[]
}

export interface NodeImage {
  assetId: string
  position: ImagePosition
  width: number
}

export interface MindNode {
  id: string
  parentId: string | null
  order: number
  branchDirection?: BranchDirection
  text: NodeText
  folded: boolean
  style: NodeStyle
  image: NodeImage | null
  notesMarkdown: string
  tags: string[]
  task: { completed: boolean } | null
}

export interface RootTopic {
  nodeId: string
  position: { x: number; y: number }
  layout: LayoutDirection
}

export interface RelationStyle {
  color?: string
  width?: number
  dash?: number[]
  startArrow?: "none" | "arrow"
  endArrow?: "none" | "arrow"
}

export interface Association {
  id: string
  sourceNodeId: string
  targetNodeId: string
  label: string
  style: RelationStyle
}

export interface SummaryRelation {
  id: string
  memberNodeIds: string[]
  summaryNodeId: string
  direction: SummaryDirection
  style: RelationStyle
}

export interface AssetRecord {
  id: string
  mediaType: string
  fileName: string
  byteLength: number
  sha256: string
}

export interface DocumentTheme {
  id: string
  name: string
  canvasColor: string
  rootStyle: NodeStyle
  nodeStyle: NodeStyle
}

export interface DocumentViewState {
  mode: "mindmap" | "outline"
  zoom: number
  viewport: { x: number; y: number }
}

export interface MindDocument {
  schemaVersion: 1
  id: string
  title: string
  roots: RootTopic[]
  nodes: Record<string, MindNode>
  associations: Association[]
  summaries: SummaryRelation[]
  assets: Record<string, AssetRecord>
  theme: DocumentTheme
  view: DocumentViewState
}
