import { useState, type FormEvent } from "react"
import type { SummaryDirection } from "../../domain/document/types"
import "./relations.css"

interface SummaryEditorProps {
  memberCount: number
  onCreate: (value: { text: string; direction: SummaryDirection }) => void
  onCancel: () => void
}

export function SummaryEditor({
  memberCount,
  onCreate,
  onCancel,
}: SummaryEditorProps) {
  const [text, setText] = useState("")
  const [direction, setDirection] = useState<SummaryDirection>("right")

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedText = text.trim()
    if (trimmedText) {
      onCreate({ text: trimmedText, direction })
    }
  }

  return (
    <form className="relation-editor" onSubmit={handleSubmit}>
      <header>
        <h2>创建总结</h2>
        <p>已选择 {memberCount} 个主题</p>
      </header>
      <label>
        <span>总结文字</span>
        <textarea
          aria-label="总结文字"
          autoFocus
          required
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <label>
        <span>总结方向</span>
        <select
          aria-label="总结方向"
          value={direction}
          onChange={(event) =>
            setDirection(event.target.value as SummaryDirection)
          }
        >
          <option value="right">右侧</option>
          <option value="left">左侧</option>
          <option value="top">上方</option>
          <option value="bottom">下方</option>
        </select>
      </label>
      <footer>
        <button type="button" onClick={onCancel}>
          取消
        </button>
        <button type="submit">创建总结</button>
      </footer>
    </form>
  )
}
