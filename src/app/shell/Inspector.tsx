import { useState } from "react"
import type {
  DocumentTheme,
  MindDocument,
  NodeImage,
  NodeStyle,
} from "../../domain/document/types"
import { NotesPanel } from "../../features/inspector/NotesPanel"
import { StylePanel } from "../../features/inspector/StylePanel"
import { TagsTasksPanel } from "../../features/inspector/TagsTasksPanel"
import { ThemePanel } from "../../features/inspector/ThemePanel"

type InspectorTab = "style" | "notes" | "tags" | "theme"

const tabs: Array<{ id: InspectorTab; label: string }> = [
  { id: "style", label: "样式" },
  { id: "notes", label: "备注" },
  { id: "tags", label: "标签/任务" },
  { id: "theme", label: "主题" },
]

interface InspectorProps {
  document: MindDocument
  selectedNodeIds: string[]
  onThemeChange: (theme: DocumentTheme) => void
  onStyleChange: (patch: NodeStyle) => void
  onImageChange: (
    patch: Partial<Pick<NodeImage, "position" | "width">>,
  ) => void
}

export function Inspector({
  document,
  selectedNodeIds,
  onThemeChange,
  onStyleChange,
  onImageChange,
}: InspectorProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>("style")

  return (
    <aside className="inspector" aria-label="检查器">
      <div className="inspector-tabs" role="tablist" aria-label="检查器面板">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`inspector-tab-${tab.id}`}
            className={[
              "inspector-tab",
              activeTab === tab.id ? "is-selected" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            aria-controls={`inspector-panel-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        id={`inspector-panel-${activeTab}`}
        className="inspector__content"
        role="tabpanel"
        aria-labelledby={`inspector-tab-${activeTab}`}
      >
        {activeTab === "style" ? (
          <StylePanel
            document={document}
            selectedNodeIds={selectedNodeIds}
            onChange={onStyleChange}
            onImageChange={onImageChange}
          />
        ) : null}
        {activeTab === "notes" ? (
          <NotesPanel document={document} selectedNodeIds={selectedNodeIds} />
        ) : null}
        {activeTab === "tags" ? (
          <TagsTasksPanel
            document={document}
            selectedNodeIds={selectedNodeIds}
          />
        ) : null}
        {activeTab === "theme" ? (
          <ThemePanel
            currentTheme={document.theme}
            onThemeChange={onThemeChange}
          />
        ) : null}
      </div>
    </aside>
  )
}
