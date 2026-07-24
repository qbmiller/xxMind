import type { DocumentTheme } from "../document/types"
import type { DocumentCommand } from "./command"

export function setDocumentTheme(theme: DocumentTheme): DocumentCommand {
  return {
    type: "document/set-theme",
    theme,
  }
}
