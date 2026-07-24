import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  ViewportPortal,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeTypes,
  type ReactFlowInstance,
} from "@xyflow/react"
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react"
import type { MindDocument } from "../../domain/document/types"
import { requestDocumentLayout } from "../layout/layoutClient"
import type {
  LayoutDocument,
  LayoutResult,
} from "../layout/types"
import {
  calculateSummaryGeometry,
  type SummaryGeometry,
} from "../relations/summaryGeometry"
import {
  resolveBranchEdgeType,
  resolveNodeStyle,
} from "../styles/styleResolver"
import { MindNodeView, type MindNodeData } from "./MindNodeView"
import "./canvas.css"

const nodeTypes: NodeTypes = {
  mindNode: MindNodeView,
}
const emptySelectedNodeIds: string[] = []
const emptyAssetUrls: Record<string, string> = {}

interface MindCanvasProps {
  document: MindDocument
  layoutDocument?: LayoutDocument
  onRootMove?: (rootId: string, position: { x: number; y: number }) => void
  onSelectionChange?: (nodeIds: string[]) => void
  selectedNodeIds?: string[]
  onNodeTextEdit?: (nodeId: string, value: string) => void
  assetUrls?: Record<string, string>
  onImageFiles?: (files: File[]) => void
  centerRequest?: { nodeId: string; requestId: number }
}

type MindFlowNode = Node<MindNodeData, "mindNode">

interface AssociationLabelOverlay {
  id: string
  label: string
  position: { x: number; y: number }
}

interface SummaryOverlay {
  id: string
  label: string
  geometry: SummaryGeometry
  color: string
  width: number
  dash: number[]
}

export function MindCanvas({
  document,
  layoutDocument = requestDocumentLayout,
  onRootMove,
  onSelectionChange,
  selectedNodeIds = emptySelectedNodeIds,
  onNodeTextEdit,
  assetUrls = emptyAssetUrls,
  onImageFiles,
  centerRequest,
}: MindCanvasProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<MindFlowNode>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [associationLabels, setAssociationLabels] = useState<
    AssociationLabelOverlay[]
  >([])
  const [summaryOverlays, setSummaryOverlays] = useState<SummaryOverlay[]>([])
  const dragPosition = useRef<{ id: string; x: number; y: number } | null>(null)
  const flowInstance = useRef<ReactFlowInstance<MindFlowNode, Edge> | null>(
    null,
  )
  const fittedLayoutSignature = useRef("")
  const handleSelectionChange = useCallback(
    ({ nodes: selectedNodes }: { nodes: MindFlowNode[] }) => {
      onSelectionChange?.(selectedNodes.map((node) => node.id))
    },
    [onSelectionChange],
  )

  useEffect(() => {
    let active = true
    let fitFrame: number | null = null
    void layoutDocument(document).then((layout) => {
      if (!active) {
        return
      }
      const flow = toFlowElements(
        document,
        layout,
        new Set(selectedNodeIds),
        onNodeTextEdit,
        assetUrls,
      )
      setNodes(flow.nodes)
      setEdges(flow.edges)
      setAssociationLabels(createAssociationLabels(document, layout))
      setSummaryOverlays(createSummaryOverlays(document, layout))
      const nextSignature = layoutSizeSignature(layout)
      const centerNode = centerRequest
        ? layout.nodes[centerRequest.nodeId]
        : undefined
      if (centerNode) {
        fitFrame = window.requestAnimationFrame(() => {
          const zoom = flowInstance.current?.getViewport().zoom ?? 1
          void flowInstance.current?.setCenter(
            centerNode.position.x + centerNode.width / 2,
            centerNode.position.y + centerNode.height / 2,
            { zoom, duration: 180 },
          )
        })
      } else if (nextSignature !== fittedLayoutSignature.current) {
        fittedLayoutSignature.current = nextSignature
        fitFrame = window.requestAnimationFrame(() => {
          flowInstance.current?.fitView({
            padding: 0.28,
            maxZoom: 1.15,
            duration: 180,
          })
        })
      }
    })
    return () => {
      active = false
      if (fitFrame !== null) {
        window.cancelAnimationFrame(fitFrame)
      }
    }
  }, [
    document,
    layoutDocument,
    onNodeTextEdit,
    selectedNodeIds,
    assetUrls,
    centerRequest,
    setEdges,
    setNodes,
  ])

  return (
    <div
      className="mind-canvas"
      role="application"
      aria-label="思维导图画布"
      onDragOver={(event) => {
        if (hasImageFiles(event.dataTransfer.files)) {
          event.preventDefault()
          event.dataTransfer.dropEffect = "copy"
        }
      }}
      onDrop={(event) => {
        const files = imageFiles(event.dataTransfer.files)
        if (files.length > 0) {
          event.preventDefault()
          onImageFiles?.(files)
        }
      }}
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
        onInit={(instance) => {
          flowInstance.current = instance
        }}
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
        <ViewportPortal>
          {associationLabels.map((association) => (
            <span
              className="association-label"
              key={association.id}
              style={{
                left: association.position.x,
                top: association.position.y,
              }}
            >
              {association.label}
            </span>
          ))}
          {summaryOverlays.map((summary) => (
            <svg
              aria-label={`总结关系：${summary.label}`}
              className="summary-overlay"
              key={summary.id}
              role="img"
            >
              <path
                d={summary.geometry.bracketPath}
                fill="none"
                stroke={summary.color}
                strokeDasharray={summary.dash.join(" ")}
                strokeWidth={summary.width}
              />
              <path
                d={[
                  `M ${summary.geometry.connector.from.x} ${summary.geometry.connector.from.y}`,
                  `L ${summary.geometry.connector.to.x} ${summary.geometry.connector.to.y}`,
                ].join(" ")}
                fill="none"
                stroke={summary.color}
                strokeDasharray={summary.dash.join(" ")}
                strokeWidth={summary.width}
              />
            </svg>
          ))}
        </ViewportPortal>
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
  assetUrls: Record<string, string> = {},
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
    const resolvedStyle = resolveNodeStyle(document, node.id)
    const imageAsset = node.image
      ? document.assets[node.image.assetId]
      : undefined
    const imageUrl = node.image ? assetUrls[node.image.assetId] : undefined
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
        image:
          node.image && imageAsset && imageUrl
            ? {
                src: imageUrl,
                alt: imageAsset.fileName,
                position: node.image.position,
                width: node.image.width,
              }
            : undefined,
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

  const treeEdges = layout.edges.map<Edge>((edge) => {
    const target = document.nodes[edge.target]
    const resolvedStyle = resolveNodeStyle(document, target.id)
    return {
      ...edge,
      type: resolveBranchEdgeType(
        resolvedStyle.branchStyle ?? "curve",
      ),
      style: {
        stroke: resolvedStyle.branchColor,
        strokeWidth: resolvedStyle.branchWidth,
        strokeDasharray: resolvedStyle.branchDash?.join(" "),
      },
    }
  })
  const associationEdges = document.associations.flatMap<Edge>((association) => {
    if (
      !layout.nodes[association.sourceNodeId] ||
      !layout.nodes[association.targetNodeId]
    ) {
      return []
    }
    const color = association.style.color ?? "#7b70b8"
    return [
      {
        id: `association-${association.id}`,
        source: association.sourceNodeId,
        target: association.targetNodeId,
        type: "smoothstep",
        className: "association-edge",
        markerStart:
          association.style.startArrow === "arrow"
            ? { type: MarkerType.ArrowClosed, color }
            : undefined,
        markerEnd:
          association.style.endArrow === "arrow"
            ? { type: MarkerType.ArrowClosed, color }
            : undefined,
        style: {
          stroke: color,
          strokeWidth: association.style.width ?? 1.75,
          strokeDasharray: association.style.dash?.join(" "),
        },
      },
    ]
  })

  return { nodes, edges: [...treeEdges, ...associationEdges] }
}

function createAssociationLabels(
  document: MindDocument,
  layout: LayoutResult,
): AssociationLabelOverlay[] {
  return document.associations.flatMap((association) => {
    if (!association.label) {
      return []
    }
    const source = layout.nodes[association.sourceNodeId]
    const target = layout.nodes[association.targetNodeId]
    if (!source || !target) {
      return []
    }
    return [
      {
        id: association.id,
        label: association.label,
        position: {
          x:
            (source.position.x +
              source.width / 2 +
              target.position.x +
              target.width / 2) /
            2,
          y:
            (source.position.y +
              source.height / 2 +
              target.position.y +
              target.height / 2) /
            2,
        },
      },
    ]
  })
}

function createSummaryOverlays(
  document: MindDocument,
  layout: LayoutResult,
): SummaryOverlay[] {
  return document.summaries.flatMap((summary) => {
    const geometry = calculateSummaryGeometry(summary, layout)
    const summaryNode = document.nodes[summary.summaryNodeId]
    if (!geometry || !summaryNode) {
      return []
    }
    return [
      {
        id: summary.id,
        label: summaryNode.text.plainText,
        geometry,
        color: summary.style.color ?? "#6f7782",
        width: summary.style.width ?? 1.75,
        dash: summary.style.dash ?? [],
      },
    ]
  })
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

function imageFiles(files: FileList | File[]): File[] {
  return Array.from(files).filter((file) => file.type.startsWith("image/"))
}

function hasImageFiles(files: FileList | File[]): boolean {
  return imageFiles(files).length > 0
}

function layoutSizeSignature(layout: LayoutResult): string {
  return Object.values(layout.nodes)
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((node) => `${node.id}:${node.width}x${node.height}`)
    .join("|")
}
