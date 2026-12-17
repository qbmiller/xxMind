import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  PanOnScrollMode,
  ReactFlow,
  ViewportPortal,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeChange,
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
import type { BranchDirection } from "../../domain/document/types"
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
import { SingleSelectionContext, MindNodeView, type MindNodeData } from "./MindNodeView"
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
  onBranchDirectionChange?: (
    nodeId: string,
    direction: BranchDirection,
  ) => void
  onSelectionChange?: (nodeIds: string[]) => void
  selectedNodeIds?: string[]
  onNodeTextEdit?: (nodeId: string, value: string) => void
  onNodeEditStart?: (nodeId: string) => void
  onNodeToggleFold?: (nodeId: string) => void
  onNodeCreateChild?: (nodeId: string) => void
  onNodeWidthChange?: (nodeId: string, width: number) => void
  onNodeAutoWidth?: (nodeId: string) => void
  assetUrls?: Record<string, string>
  onImageFiles?: (files: File[]) => void
  centerRequest?: { nodeId: string; requestId: number }
  editRequest?: { nodeId: string; requestId: number }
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
  onBranchDirectionChange,
  onSelectionChange,
  selectedNodeIds = emptySelectedNodeIds,
  onNodeTextEdit,
  onNodeEditStart,
  onNodeToggleFold,
  onNodeCreateChild,
  onNodeWidthChange,
  onNodeAutoWidth,
  assetUrls = emptyAssetUrls,
  onImageFiles,
  centerRequest,
  editRequest,
}: MindCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const usesMacTrackpadGestures = isMacPlatform()
  const [nodes, setNodes, onNodesChange] = useNodesState<MindFlowNode>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [associationLabels, setAssociationLabels] = useState<
    AssociationLabelOverlay[]
  >([])
  const [summaryOverlays, setSummaryOverlays] = useState<SummaryOverlay[]>([])
  const dragPosition = useRef<{ id: string; x: number; y: number } | null>(null)
  const layoutRef = useRef<LayoutResult | null>(null)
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
  const handleNodesChange = useCallback(
    (changes: NodeChange<MindFlowNode>[]) => {
      // Drag positions are applied in onNodeDrag so a late React Flow change
      // cannot restore a stale, temporary position after a layout refresh.
      onNodesChange(changes.filter((change) => change.type !== "position"))
    },
    [onNodesChange],
  )

  useEffect(() => {
    let active = true
    let fitFrame: number | null = null
    let editFocusFrame: number | null = null
    void layoutDocument(document).then((layout) => {
      if (!active) {
        return
      }
      layoutRef.current = layout
      const flow = toFlowElements(
        document,
        layout,
        new Set(selectedNodeIds),
        onNodeTextEdit,
        onNodeEditStart,
        onNodeToggleFold,
        onNodeCreateChild,
        onNodeWidthChange,
        onNodeAutoWidth,
        assetUrls,
        editRequest,
      )
      setNodes(flow.nodes)
      setEdges(flow.edges)
      setAssociationLabels(createAssociationLabels(document, layout))
      setSummaryOverlays(createSummaryOverlays(document, layout))
      if (editRequest) {
        editFocusFrame = focusRequestedNodeEditor(
          canvasRef.current,
          editRequest.nodeId,
          () => active,
        )
      }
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
      if (editFocusFrame !== null) {
        window.cancelAnimationFrame(editFocusFrame)
      }
    }
  }, [
    document,
    layoutDocument,
    onNodeTextEdit,
    onNodeEditStart,
    onNodeToggleFold,
    onNodeCreateChild,
    onNodeWidthChange,
    onNodeAutoWidth,
    selectedNodeIds,
    assetUrls,
    centerRequest,
    editRequest,
    setEdges,
    setNodes,
  ])

  return (
    <div
      ref={canvasRef}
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
      <SingleSelectionContext.Provider value={nodes.filter((node) => node.selected).length === 1}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onInit={(instance) => {
          flowInstance.current = instance
        }}
        onNodesChange={handleNodesChange}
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
          const deltaX = previous?.id === node.id
            ? node.position.x - previous.x
            : 0
          const deltaY = previous?.id === node.id
            ? node.position.y - previous.y
            : 0
          const descendants = isRoot(document, node.id)
            ? descendantIds(document, node.id)
            : new Set<string>()
          setNodes((current) =>
            current.map((candidate) =>
              candidate.id === node.id
                ? { ...candidate, position: { ...node.position } }
                : descendants.has(candidate.id)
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
          if (isRoot(document, node.id)) {
            dragPosition.current = {
              id: node.id,
              x: node.position.x,
              y: node.position.y,
            }
          }
        }}
        onNodeDragStop={(_, node) => {
          if (isRoot(document, node.id)) {
            onRootMove?.(node.id, node.position)
          } else {
            const branchDrop = branchDirectionForDrop(
              document,
              node.id,
              node.position,
              layoutRef.current,
            )
            if (branchDrop) {
              restoreLayout(layoutRef.current, setNodes)
              onBranchDirectionChange?.(
                branchDrop.branchId,
                branchDrop.direction,
              )
            } else {
              restoreLayout(layoutRef.current, setNodes)
            }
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
        nodesFocusable={false}
        selectionOnDrag
        panOnDrag={[1, 2]}
        zoomOnScroll={!usesMacTrackpadGestures}
        panOnScroll={usesMacTrackpadGestures}
        panOnScrollMode={PanOnScrollMode.Free}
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
      </SingleSelectionContext.Provider>
    </div>
  )
}

function focusRequestedNodeEditor(
  canvas: HTMLDivElement | null,
  nodeId: string,
  isActive: () => boolean,
  attempts = 180,
): number | null {
  if (!canvas || attempts <= 0) {
    return null
  }
  return window.requestAnimationFrame(() => {
    if (!isActive()) {
      return
    }
    const nodeElement = Array.from(
      canvas.querySelectorAll<HTMLElement>(".react-flow__node[data-id]"),
    ).find((element) => element.dataset.id === nodeId)
    const editor = nodeElement?.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="节点标题"]',
    )
    if (editor) {
      if (document.activeElement === editor) {
        return
      }
      editor.focus({ preventScroll: true })
      if (document.activeElement === editor) {
        editor.select()
        return
      }
    }
    focusRequestedNodeEditor(canvas, nodeId, isActive, attempts - 1)
  })
}

function isMacPlatform(): boolean {
  return typeof navigator !== "undefined" && /Mac/.test(
    `${navigator.platform} ${navigator.userAgent}`,
  )
}

function toFlowElements(
  document: MindDocument,
  layout: LayoutResult,
  selectedNodeIds: Set<string>,
  onNodeTextEdit?: (nodeId: string, value: string) => void,
  onNodeEditStart?: (nodeId: string) => void,
  onNodeToggleFold?: (nodeId: string) => void,
  onNodeCreateChild?: (nodeId: string) => void,
  onNodeWidthChange?: (nodeId: string, width: number) => void,
  onNodeAutoWidth?: (nodeId: string) => void,
  assetUrls: Record<string, string> = {},
  editRequest?: { nodeId: string; requestId: number },
): { nodes: MindFlowNode[]; edges: Edge[] } {
  const directions = new Map<string, BranchDirection>()
  for (const root of document.roots) {
    directions.set(root.nodeId, root.layout === "balanced" ? "right" :
      root.layout === "vertical-balanced" ? "down" : root.layout)
  }
  for (const edge of layout.edges) {
    directions.set(edge.target, edge.direction ?? "right")
  }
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
      // Keep the focused textarea visible while React Flow measures the new layout.
      initialWidth: layoutNode.width,
      initialHeight: layoutNode.height,
      draggable: true,
      selected: selectedNodeIds.has(node.id),
      data: {
        label: node.text.plainText,
        isRoot: isRootNode,
        folded: node.folded,
        childCount: childCounts.get(node.id) ?? 0,
        shape: resolvedStyle.shape ?? "rounded-rectangle",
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
        onEditStart: onNodeEditStart,
        onCreateChild: onNodeCreateChild,
        onToggleFold: onNodeToggleFold,
        direction: directions.get(node.id) ?? "right",
        backgroundColor: resolvedStyle.backgroundColor,
        borderColor: resolvedStyle.borderColor,
        textAlign: resolvedStyle.textAlign,
        wrapText: resolvedStyle.wrapText,
        editRequestId:
          editRequest?.nodeId === node.id
            ? editRequest.requestId
            : undefined,
        editingNodeId: editRequest?.nodeId,
        onWidthChange: onNodeWidthChange,
        onAutoWidth: onNodeAutoWidth,
      },
      style: {
        width: layoutNode.width,
        minHeight: layoutNode.height,
        color: resolvedStyle.color,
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
      sourceHandle: edge.direction ?? "right",
      targetHandle: edge.direction ?? "right",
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

export function branchDirectionForDrop(
  document: MindDocument,
  nodeId: string,
  position: { x: number; y: number },
  layout: LayoutResult | null,
): { branchId: string; direction: BranchDirection } | undefined {
  const branch = findRootBranch(document, nodeId)
  const rootLayout = branch ? layout?.nodes[branch.rootId] : undefined
  const root = branch
    ? document.roots.find((candidate) => candidate.nodeId === branch.rootId)
    : undefined
  const nodeLayout = layout?.nodes[nodeId]
  if (!branch || !root || !rootLayout || !nodeLayout) {
    return undefined
  }

  const vertical = root.layout === "down" || root.layout === "vertical-balanced"
  const nodeCenter = vertical
    ? position.y + nodeLayout.height / 2
    : position.x + nodeLayout.width / 2
  const rootCenter = vertical
    ? rootLayout.position.y + rootLayout.height / 2
    : rootLayout.position.x + rootLayout.width / 2
  const offset = nodeCenter - rootCenter
  const threshold = 48
  if (offset > threshold) {
    return {
      branchId: branch.branchId,
      direction: vertical ? "down" : "right",
    }
  }
  if (offset < -threshold) {
    return {
      branchId: branch.branchId,
      direction: vertical ? "up" : "left",
    }
  }
  return undefined
}

function findRootBranch(
  document: MindDocument,
  nodeId: string,
): { rootId: string; branchId: string } | undefined {
  const rootIds = new Set(document.roots.map((root) => root.nodeId))
  const visited = new Set<string>()
  let current = document.nodes[nodeId]
  while (current?.parentId && !visited.has(current.id)) {
    visited.add(current.id)
    if (rootIds.has(current.parentId)) {
      return { rootId: current.parentId, branchId: current.id }
    }
    current = document.nodes[current.parentId]
  }
  return undefined
}

function restoreLayout(
  layout: LayoutResult | null,
  setNodes: (updater: (nodes: MindFlowNode[]) => MindFlowNode[]) => void,
): void {
  if (!layout) {
    return
  }
  setNodes((nodes) =>
    nodes.map((node) =>
      layout.nodes[node.id]
        ? { ...node, position: { ...layout.nodes[node.id].position } }
        : node,
    ),
  )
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
