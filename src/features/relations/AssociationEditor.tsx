import { useState, type FormEvent } from "react"
import "./relations.css"

interface AssociationEditorProps {
  sourceLabel: string
  targetLabel: string
  onCreate: (label: string) => void
  onCancel: () => void
}

export function AssociationEditor({
  sourceLabel,
  targetLabel,
  onCreate,
  onCancel,
}: AssociationEditorProps) {
  const [label, setLabel] = useState("")

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onCreate(label.trim())
  }

  return (
    <form className="relation-editor" onSubmit={handleSubmit}>
      <header>
        <h2>创建关联</h2>
        <p>
          {sourceLabel} → {targetLabel}
        </p>
      </header>
      <label>
        <span>关联标签</span>
        <input
          aria-label="关联标签"
          autoFocus
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
      </label>
      <footer>
        <button type="button" onClick={onCancel}>
          取消
        </button>
        <button type="submit">创建关联</button>
      </footer>
    </form>
  )
}
