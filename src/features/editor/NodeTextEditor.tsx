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
  onCreateChild?: () => void
}

export function NodeTextEditor({
  value,
  onCommit,
  onCancel,
  onCreateChild,
}: NodeTextEditorProps) {
  const [draft, setDraft] = useState(value)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const finished = useRef(false)
  const interacted = useRef(false)
  const focusSettled = useRef(false)
  const blurFrame = useRef<number | undefined>(undefined)

  useEffect(() => {
    setDraft(value)
    finished.current = false
    interacted.current = false
    focusSettled.current = false
    editorRef.current?.focus()
    editorRef.current?.select()
    // React Flow focuses the selected node as it finishes mounting. Defer the
    // focus restoration so that selection cannot immediately blur and close a
    // newly-created node editor.
    let settleFrame: number | undefined
    const frame = window.requestAnimationFrame(() => {
      if (!interacted.current && document.activeElement !== editorRef.current) {
        editorRef.current?.focus()
        editorRef.current?.select()
      }
      settleFrame = window.requestAnimationFrame(() => {
        focusSettled.current = true
      })
    })
    return () => {
      window.cancelAnimationFrame(frame)
      if (settleFrame !== undefined) {
        window.cancelAnimationFrame(settleFrame)
      }
      if (blurFrame.current !== undefined) {
        window.cancelAnimationFrame(blurFrame.current)
      }
    }
  }, [value])

  const commit = () => {
    if (finished.current) {
      return
    }
    finished.current = true
    onCommit(draft.trim() || "未命名主题")
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    interacted.current = true
    event.stopPropagation()
    if (event.key === "Escape") {
      event.preventDefault()
      finished.current = true
      onCancel?.()
      return
    }
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault()
      commit()
      onCreateChild?.()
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
      onKeyDown={handleKeyDown}
      onFocus={() => {
        if (blurFrame.current !== undefined) {
          window.cancelAnimationFrame(blurFrame.current)
          blurFrame.current = undefined
        }
      }}
      onBlur={() => {
        const focusWasSettling = !focusSettled.current
        blurFrame.current = window.requestAnimationFrame(() => {
          blurFrame.current = undefined
          if (focusWasSettling && !interacted.current) {
            editorRef.current?.focus()
            editorRef.current?.select()
            return
          }
          if (document.activeElement !== editorRef.current) {
            commit()
          }
        })
      }}
      onPointerDown={(event) => {
        interacted.current = true
        event.stopPropagation()
      }}
      onChange={(event) => {
        interacted.current = true
        setDraft(event.currentTarget.value)
      }}
    />
  )
}
