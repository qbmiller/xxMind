import { useState } from "react"
import { Plus, X } from "lucide-react"

interface TagEditorProps {
  tags: string[]
  disabled: boolean
  onChange: (tags: string[]) => void
}

export function TagEditor({
  tags,
  disabled,
  onChange,
}: TagEditorProps) {
  const [draft, setDraft] = useState("")

  const addTag = () => {
    const tag = draft.trim()
    if (!tag) {
      return
    }
    const normalized = tag.normalize("NFKC").toLocaleLowerCase("zh-CN")
    if (
      !tags.some(
        (candidate) =>
          candidate.normalize("NFKC").toLocaleLowerCase("zh-CN") ===
          normalized,
      )
    ) {
      onChange([...tags, tag])
    }
    setDraft("")
  }

  return (
    <div className="tag-editor">
      <div className="tag-editor__list" aria-label="节点标签">
        {tags.length === 0 ? (
          <span className="tag-editor__empty">无标签</span>
        ) : null}
        {tags.map((tag) => (
          <span className="tag-chip" key={tag}>
            {tag}
            <button
              type="button"
              aria-label={`移除标签 ${tag}`}
              disabled={disabled}
              onClick={() =>
                onChange(tags.filter((candidate) => candidate !== tag))
              }
            >
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
      </div>
      <div className="tag-editor__input-row">
        <input
          type="text"
          aria-label="添加标签"
          value={draft}
          disabled={disabled}
          placeholder="输入标签"
          onChange={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              addTag()
            }
          }}
        />
        <button
          type="button"
          title="添加标签"
          aria-label="添加标签"
          disabled={disabled || !draft.trim()}
          onClick={addTag}
        >
          <Plus size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
