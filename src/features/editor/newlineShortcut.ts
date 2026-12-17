import { create } from "zustand"

export const newlineOptions = [
  { key: "ctrlKey", label: "Control + Enter" },
  { key: "shiftKey", label: "Shift + Enter" },
  { key: "metaKey", label: "Command + Enter" },
] as const

type Modifier = typeof newlineOptions[number]["key"]
const storageKey = "xxmind.editor.newlineModifier"

function readModifier(): Modifier {
  try {
    const saved = localStorage.getItem(storageKey)
    return newlineOptions.find(({ key }) => key === saved)?.key ?? "ctrlKey"
  } catch {
    return "ctrlKey"
  }
}

export const useNewlineShortcut = create<{
  modifier: Modifier
  setModifier: (modifier: Modifier) => void
}>((set) => ({
  modifier: readModifier(),
  setModifier(modifier) {
    set({ modifier })
    try {
      localStorage.setItem(storageKey, modifier)
    } catch {
      // Keep the current session usable when storage is unavailable.
    }
  },
}))
