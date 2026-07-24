import { useMemo, useState } from "react"
import { CheckSquare2, Search, Tag, X } from "lucide-react"
import type { MindDocument } from "../../domain/document/types"
import {
  type DocumentSearchIndex,
  type SearchField,
  type SearchTaskState,
} from "./searchIndex"
import "./search.css"

interface SearchPanelProps {
  document: MindDocument
  index: DocumentSearchIndex
  onClose: () => void
  onSelectResult: (nodeId: string) => void
  onReplace: (
    query: string,
    replacement: string,
    nodeIds: string[],
  ) => void
}

const fieldLabels: Record<SearchField, string> = {
  title: "标题",
  link: "链接",
  note: "备注",
  summary: "总结",
  tag: "标签",
  task: "任务",
  filter: "筛选",
}

const replaceableFields = new Set<SearchField>([
  "title",
  "link",
  "note",
  "summary",
])

export function SearchPanel({
  document,
  index,
  onClose,
  onSelectResult,
  onReplace,
}: SearchPanelProps) {
  const [query, setQuery] = useState("")
  const [replacement, setReplacement] = useState("")
  const [tag, setTag] = useState("")
  const [taskState, setTaskState] =
    useState<SearchTaskState>("any")
  const results = useMemo(
    () => {
      index.update(document)
      return index.search({ query, tag, taskState })
    },
    [document, index, query, tag, taskState],
  )
  const replaceNodeIds = [
    ...new Set(
      results
        .filter((result) => replaceableFields.has(result.field))
        .map((result) => result.nodeId),
    ),
  ]

  return (
    <section
      className="search-panel"
      role="dialog"
      aria-label="查找与替换"
    >
      <header className="floating-panel__header">
        <strong>查找与替换</strong>
        <button
          className="panel-icon-button"
          type="button"
          title="关闭查找"
          aria-label="关闭查找"
          onClick={onClose}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </header>

      <div className="search-panel__body">
        <label className="search-field">
          <Search size={15} aria-hidden="true" />
          <input
            autoFocus
            type="search"
            aria-label="查找内容"
            value={query}
            placeholder="查找标题、链接或备注"
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
        <label className="search-field search-field--replace">
          <span aria-hidden="true">→</span>
          <input
            type="text"
            aria-label="替换为"
            value={replacement}
            placeholder="替换为"
            onChange={(event) => setReplacement(event.currentTarget.value)}
          />
          <button
            type="button"
            disabled={!query || replaceNodeIds.length === 0}
            onClick={() =>
              onReplace(query, replacement, replaceNodeIds)
            }
          >
            全部替换
          </button>
        </label>

        <div className="search-filters">
          <label>
            <Tag size={14} aria-hidden="true" />
            <select
              aria-label="标签筛选"
              value={tag}
              onChange={(event) => setTag(event.currentTarget.value)}
            >
              <option value="">全部标签</option>
              {index.availableTags().map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label>
            <CheckSquare2 size={14} aria-hidden="true" />
            <select
              aria-label="任务筛选"
              value={taskState}
              onChange={(event) =>
                setTaskState(
                  event.currentTarget.value as SearchTaskState,
                )
              }
            >
              <option value="any">全部任务</option>
              <option value="none">非任务</option>
              <option value="incomplete">待完成</option>
              <option value="completed">已完成</option>
            </select>
          </label>
        </div>
      </div>

      <div className="search-results" role="list" aria-label="查找结果">
        {results.map((result, indexPosition) => {
          const node = document.nodes[result.nodeId]
          if (!node) {
            return null
          }
          return (
            <div
              key={`${result.nodeId}-${result.field}-${indexPosition}`}
              role="listitem"
            >
              <button
                type="button"
                aria-label={`${node.text.plainText || "未命名主题"}，${fieldLabels[result.field]}`}
                onClick={() => onSelectResult(result.nodeId)}
              >
                <span>{fieldLabels[result.field]}</span>
                <strong>{node.text.plainText || "未命名主题"}</strong>
                <small>{result.text}</small>
              </button>
            </div>
          )
        })}
        {results.length === 0 ? (
          <p>
            {query || tag || taskState !== "any"
              ? "没有匹配结果"
              : "输入内容或选择筛选条件"}
          </p>
        ) : null}
      </div>
    </section>
  )
}
