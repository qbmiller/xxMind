import { useEffect, useState } from "react"

interface NotesEditorProps {
  value: string
  disabled: boolean
  onCommit: (value: string) => void
}

export function NotesEditor({
  value,
  disabled,
  onCommit,
}: NotesEditorProps) {
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    setDraft(value)
  }, [value])

  const commit = () => {
    if (!disabled && draft !== value) {
      onCommit(draft)
    }
  }

  return (
    <textarea
      className="notes-input"
      aria-label="Markdown 备注"
      value={draft}
      placeholder={disabled ? "选择一个节点" : "添加备注…"}
      disabled={disabled}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
          event.preventDefault()
          commit()
          event.currentTarget.blur()
        }
      }}
    />
  )
}
