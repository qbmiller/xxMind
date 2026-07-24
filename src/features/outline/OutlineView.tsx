import { useEffect, useRef, useState } from "react"
import {
  editNodeText,
  reorderNode,
  setNodeFolded,
} from "../../domain/commands/nodeCommands"
import type { DocumentCommand } from "../../domain/commands/command"
import type { MindDocument, MindNode } from "../../domain/document/types"
import { OutlineRow } from "./OutlineRow"
import "./outline.css"

interface OutlineViewProps {
  document: MindDocument
  selectedNodeIds: string[]
  onSelectionChange: (nodeIds: string[]) => void
  onCommand: (command: DocumentCommand) => void
}

export function OutlineView({
  document,
  selectedNodeIds,
  onSelectionChange,
  onCommand,
}: OutlineViewProps) {
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const selectedNodeId = selectedNodeIds[0]
    if (!selectedNodeId) {
      return
    }
    const selected = [
      ...(scrollerRef.current?.querySelectorAll<HTMLElement>(
        "[data-node-id]",
      ) ?? []),
    ].find((element) => element.dataset.nodeId === selectedNodeId)
    selected?.scrollIntoView?.({ block: "nearest" })
  }, [document, selectedNodeIds])

  const renderNode = (node: MindNode, depth: number) => {
    const siblings = siblingsOf(document, node)
    const siblingIndex = siblings.findIndex((candidate) => candidate.id === node.id)
    const children = orderedChildren(document, node.id)

    return (
      <OutlineRow
        key={node.id}
        node={node}
        depth={depth}
        selected={selectedNodeIds.includes(node.id)}
        editing={editingNodeId === node.id}
        childCount={children.length}
        canMoveUp={siblingIndex > 0}
        canMoveDown={siblingIndex >= 0 && siblingIndex < siblings.length - 1}
        onSelect={() => onSelectionChange([node.id])}
        onEditStart={() => {
          onSelectionChange([node.id])
          setEditingNodeId(node.id)
        }}
        onEditCommit={(value) => {
          setEditingNodeId(null)
          if (value !== node.text.plainText) {
            onCommand(editNodeText(node.id, value))
          }
        }}
        onEditCancel={() => setEditingNodeId(null)}
        onFoldToggle={() => onCommand(setNodeFolded(node.id, !node.folded))}
        onMoveUp={() => onCommand(reorderNode(node.id, siblingIndex - 1))}
        onMoveDown={() => onCommand(reorderNode(node.id, siblingIndex + 1))}
      >
        {!node.folded && children.length > 0 ? (
          <ul role="group">
            {children.map((child) => renderNode(child, depth + 1))}
          </ul>
        ) : null}
      </OutlineRow>
    )
  }

  return (
    <section className="outline-view" aria-label="大纲视图">
      <header className="outline-view__header">
        <span>大纲</span>
        <strong>{Object.keys(document.nodes).length} 个节点</strong>
      </header>
      <div className="outline-view__scroller" ref={scrollerRef}>
        <ul className="outline-tree" role="tree" aria-label={document.title}>
          {document.roots
            .map((root) => document.nodes[root.nodeId])
            .filter((node): node is MindNode => node !== undefined)
            .map((node) => renderNode(node, 0))}
        </ul>
      </div>
    </section>
  )
}

function orderedChildren(document: MindDocument, parentId: string): MindNode[] {
  return Object.values(document.nodes)
    .filter((node) => node.parentId === parentId)
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
}

function siblingsOf(document: MindDocument, node: MindNode): MindNode[] {
  if (node.parentId) {
    return orderedChildren(document, node.parentId)
  }
  return document.roots
    .map((root) => document.nodes[root.nodeId])
    .filter((candidate): candidate is MindNode => candidate !== undefined)
}
