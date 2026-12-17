import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"
import { useNewlineShortcut } from "./newlineShortcut"

interface NodeTextEditorProps {
  value: string
  onCommit: (value: string) => void
  standby?: boolean
  onTyping?: () => void
  onCreateChild?: () => void
}

export function NodeTextEditor({
  value,
  onCommit,
  standby = false,
  onTyping,
  onCreateChild,
}: NodeTextEditorProps) {
  const [draft, setDraft] = useState(value)
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const typing = useRef(false)
  const finished = useRef(false)
  const interacted = useRef(false)
  const focusSettled = useRef(false)
  const blurFrame = useRef<number | undefined>(undefined)

  useLayoutEffect(() => {
    const editor = editorRef.current
    if (standby) {
      typing.current = false
      setDraft(value)
      if (document.activeElement === document.body) {
        editor?.focus({ preventScroll: true })
      }
      return
    }
    // Keep the same textarea and selection through the first IME composition.
    finished.current = false
    interacted.current = typing.current
    focusSettled.current = typing.current
    if (!typing.current) {
      setDraft(value)
      editor?.focus({ preventScroll: true })
      editor?.select()
    }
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
  }, [standby, value])

  const commit = () => {
    if (finished.current) {
      return
    }
    finished.current = true
    onCommit(draft.trim() || "未命名主题")
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      event.stopPropagation()
      return
    }
    if (standby) {
      return
    }
    interacted.current = true
    event.stopPropagation()
    if (event.key === "Escape") {
      event.preventDefault()
      commit()
      return
    }
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault()
      commit()
      onCreateChild?.()
      return
    }
    if (event.key === "Enter") {
      event.preventDefault()
      const { modifier } = useNewlineShortcut.getState()
      const modifiers = [event.ctrlKey, event.shiftKey, event.metaKey, event.altKey]
      if (event[modifier] && modifiers.filter(Boolean).length === 1) {
        const editor = event.currentTarget
        editor.setRangeText("\n", editor.selectionStart, editor.selectionEnd, "end")
        setDraft(editor.value)
      } else {
        commit()
      }
    }
  }

  return (
    <textarea
      ref={editorRef}
      className="node-text-editor nodrag nopan"
      aria-label={standby ? "输入以替换节点标题" : "节点标题"}
      data-standby={standby || undefined}
      tabIndex={standby ? -1 : undefined}
      rows={Math.max(1, Math.min(5, draft.split("\n").length))}
      value={standby ? "" : draft}
      onKeyDown={handleKeyDown}
      onFocus={() => {
        if (blurFrame.current !== undefined) {
          window.cancelAnimationFrame(blurFrame.current)
          blurFrame.current = undefined
        }
      }}
      onBlur={() => {
        if (standby) {
          return
        }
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
        if (standby) {
          typing.current = true
          onTyping?.()
        }
        interacted.current = true
        setDraft(event.currentTarget.value)
      }}
    />
  )
}
