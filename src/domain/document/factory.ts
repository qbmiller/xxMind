import type {
  BranchDirection,
  MindDocument,
  MindNode,
} from "./types"

interface CreateMindNodeOptions {
  id: string
  parentId?: string | null
  order?: number
  branchDirection?: BranchDirection
  text?: string
}

export function createMindNode({
  id,
  parentId = null,
  order = 0,
  branchDirection,
  text = "中心主题",
}: CreateMindNodeOptions): MindNode {
  return {
    id,
    parentId,
    order,
    branchDirection,
    text: {
      plainText: text,
      marks: [],
    },
    folded: false,
    style: {},
    image: null,
    notesMarkdown: "",
    tags: [],
    task: null,
  }
}

interface CreateMindDocumentOptions {
  documentId: string
  rootId: string
  title?: string
}

export function createMindDocument({
  documentId,
  rootId,
  title = "未命名导图",
}: CreateMindDocumentOptions): MindDocument {
  return {
    schemaVersion: 1,
    id: documentId,
    title,
    roots: [
      {
        nodeId: rootId,
        position: { x: 0, y: 0 },
        layout: "right",
      },
    ],
    nodes: {
      [rootId]: createMindNode({ id: rootId }),
    },
    associations: [],
    summaries: [],
    assets: {},
    theme: {
      id: "quiet-light",
      name: "Quiet Light",
      canvasColor: "#f1f2f7",
      rootStyle: {
        shape: "rounded-rectangle",
        backgroundColor: "#ffffff",
        color: "#40434a",
      },
      nodeStyle: {
        shape: "rounded-rectangle",
        color: "#555960",
        branchStyle: "curve",
      },
    },
    view: {
      mode: "mindmap",
      zoom: 1,
      viewport: { x: 0, y: 0 },
    },
  }
}
