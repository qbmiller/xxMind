import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"

interface NodeTextEditorProps {
  value: string
  onCommit: (value: string) => void
  onCancel?: () => void
}

export function NodeTextEditor({
  value,
  onCommit,
  onCancel,
}: NodeTextEditorProps) {
  const [draft, setDraft] = useState(value)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const finished = useRef(false)

  useEffect(() => {
    setDraft(value)
    finished.current = false
    editorRef.current?.focus()
    editorRef.current?.select()
  }, [value])

  const commit = () => {
    if (finished.current) {
      return
    }
    finished.current = true
    onCommit(draft.trim() || "未命名主题")
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation()
    if (event.key === "Escape") {
      event.preventDefault()
      finished.current = true
      onCancel?.()
      return
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      commit()
    }
  }

  return (
    <textarea
      ref={editorRef}
      className="node-text-editor nodrag nopan"
      aria-label="节点标题"
      rows={Math.max(1, Math.min(5, draft.split("\n").length))}
      value={draft}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onKeyDown={handleKeyDown}
      onBlur={commit}
      onPointerDown={(event) => event.stopPropagation()}
    />
  )
}
