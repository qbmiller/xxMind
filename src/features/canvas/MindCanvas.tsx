import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeTypes,
} from "@xyflow/react"
import {
  useCallback,
  useEffect,
  useRef,
  type CSSProperties,
} from "react"
import type { MindDocument } from "../../domain/document/types"
import { requestDocumentLayout } from "../layout/layoutClient"
import type {
  LayoutDocument,
  LayoutResult,
} from "../layout/types"
import { MindNodeView, type MindNodeData } from "./MindNodeView"
import "./canvas.css"

const nodeTypes: NodeTypes = {
  mindNode: MindNodeView,
}
const emptySelectedNodeIds: string[] = []

interface MindCanvasProps {
  document: MindDocument
  layoutDocument?: LayoutDocument
  onRootMove?: (rootId: string, position: { x: number; y: number }) => void
  onSelectionChange?: (nodeIds: string[]) => void
  selectedNodeIds?: string[]
  onNodeTextEdit?: (nodeId: string, value: string) => void
}

type MindFlowNode = Node<MindNodeData, "mindNode">

export function MindCanvas({
  document,
  layoutDocument = requestDocumentLayout,
  onRootMove,
  onSelectionChange,
  selectedNodeIds = emptySelectedNodeIds,
  onNodeTextEdit,
}: MindCanvasProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<MindFlowNode>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const dragPosition = useRef<{ id: string; x: number; y: number } | null>(null)
  const handleSelectionChange = useCallback(
    ({ nodes: selectedNodes }: { nodes: MindFlowNode[] }) => {
      onSelectionChange?.(selectedNodes.map((node) => node.id))
    },
    [onSelectionChange],
  )

  useEffect(() => {
    let active = true
    void layoutDocument(document).then((layout) => {
      if (!active) {
        return
      }
      const flow = toFlowElements(
        document,
        layout,
        new Set(selectedNodeIds),
        onNodeTextEdit,
      )
      setNodes(flow.nodes)
      setEdges(flow.edges)
    })
    return () => {
      active = false
    }
  }, [
    document,
    layoutDocument,
    onNodeTextEdit,
    selectedNodeIds,
    setEdges,
    setNodes,
  ])

  return (
    <div
      className="mind-canvas"
      role="application"
      aria-label="思维导图画布"
      style={
        {
          "--canvas-bg": document.theme.canvasColor,
          "--canvas-dot": dotColor(document.theme.canvasColor),
        } as CSSProperties
      }
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStart={(_, node) => {
          if (isRoot(document, node.id)) {
            dragPosition.current = {
              id: node.id,
              x: node.position.x,
              y: node.position.y,
            }
          }
        }}
        onNodeDrag={(_, node) => {
          const previous = dragPosition.current
          if (!previous || previous.id !== node.id) {
            return
          }
          const deltaX = node.position.x - previous.x
          const deltaY = node.position.y - previous.y
          const descendants = descendantIds(document, node.id)
          setNodes((current) =>
            current.map((candidate) =>
              candidate.id !== node.id && descendants.has(candidate.id)
                ? {
                    ...candidate,
                    position: {
                      x: candidate.position.x + deltaX,
                      y: candidate.position.y + deltaY,
                    },
                  }
                : candidate,
            ),
          )
          dragPosition.current = {
            id: node.id,
            x: node.position.x,
            y: node.position.y,
          }
        }}
        onNodeDragStop={(_, node) => {
          if (isRoot(document, node.id)) {
            onRootMove?.(node.id, node.position)
          }
          dragPosition.current = null
        }}
        onSelectionChange={handleSelectionChange}
        fitView
        fitViewOptions={{ padding: 0.28, maxZoom: 1.15 }}
        minZoom={0.15}
        maxZoom={2.4}
        nodesDraggable
        nodesConnectable={false}
        selectionOnDrag
        panOnDrag={[1, 2]}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1}
          color="var(--canvas-dot)"
        />
        <Controls showInteractive={false} position="bottom-left" />
      </ReactFlow>
    </div>
  )
}

function toFlowElements(
  document: MindDocument,
  layout: LayoutResult,
  selectedNodeIds: Set<string>,
  onNodeTextEdit?: (nodeId: string, value: string) => void,
): { nodes: MindFlowNode[]; edges: Edge[] } {
  const rootIds = new Set(document.roots.map((root) => root.nodeId))
  const childCounts = new Map<string, number>()
  for (const node of Object.values(document.nodes)) {
    if (node.parentId) {
      childCounts.set(node.parentId, (childCounts.get(node.parentId) ?? 0) + 1)
    }
  }

  const nodes = Object.values(layout.nodes).map<MindFlowNode>((layoutNode) => {
    const node = document.nodes[layoutNode.id]
    const isRootNode = rootIds.has(node.id)
    const themeStyle = isRootNode
      ? document.theme.rootStyle
      : document.theme.nodeStyle
    const resolvedStyle = { ...themeStyle, ...node.style }
    return {
      id: node.id,
      type: "mindNode",
      position: layoutNode.position,
      draggable: rootIds.has(node.id),
      selected: selectedNodeIds.has(node.id),
      data: {
        label: node.text.plainText,
        isRoot: isRootNode,
        folded: node.folded,
        childCount: childCounts.get(node.id) ?? 0,
        shape: resolvedStyle.shape ?? (isRootNode ? "rounded-rectangle" : "underline"),
        onTextEdit: onNodeTextEdit,
      },
      style: {
        width: layoutNode.width,
        minHeight: layoutNode.height,
        color: resolvedStyle.color,
        backgroundColor: resolvedStyle.backgroundColor,
        borderColor: resolvedStyle.borderColor,
        fontFamily: resolvedStyle.fontFamily,
        fontSize: resolvedStyle.fontSize,
        fontWeight: resolvedStyle.fontWeight,
        textAlign: resolvedStyle.textAlign,
        ["--node-branch-color" as string]:
          resolvedStyle.branchColor ?? "#55b5dc",
      },
    }
  })

  const edges = layout.edges.map<Edge>((edge) => {
    const target = document.nodes[edge.target]
    const branchColor =
      target.style.branchColor ??
      document.theme.nodeStyle.branchColor ??
      "#55b5dc"
    return {
      ...edge,
      type: target.style.branchStyle === "straight" ? "straight" : "smoothstep",
      style: {
        stroke: branchColor,
        strokeWidth: target.style.branchWidth ?? 2,
      },
    }
  })

  return { nodes, edges }
}

function dotColor(canvasColor: string): string {
  const hex = canvasColor.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i)
  if (!hex) {
    return "rgba(112, 118, 130, 0.28)"
  }
  const luminance =
    (Number.parseInt(hex[1], 16) * 0.2126 +
      Number.parseInt(hex[2], 16) * 0.7152 +
      Number.parseInt(hex[3], 16) * 0.0722) /
    255
  return luminance < 0.45
    ? "rgba(255, 255, 255, 0.16)"
    : "rgba(91, 98, 112, 0.22)"
}

function isRoot(document: MindDocument, nodeId: string): boolean {
  return document.roots.some((root) => root.nodeId === nodeId)
}

function descendantIds(document: MindDocument, nodeId: string): Set<string> {
  const descendants = new Set<string>()
  const stack = [nodeId]
  while (stack.length > 0) {
    const parentId = stack.pop()
    for (const node of Object.values(document.nodes)) {
      if (node.parentId === parentId && !descendants.has(node.id)) {
        descendants.add(node.id)
        stack.push(node.id)
      }
    }
  }
  return descendants
}
