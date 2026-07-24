import { countMarkdownLinks } from "./markdown/sanitizeMarkdown"
import type { ImportResult, ImportWarning } from "./types"
import {
  ImportFailure,
  type ImportFailureCode,
} from "./types"

export interface ImportCounts {
  roots: number
  nodes: number
  notes: number
  links: number
  folded: number
}

export interface ImportSuccessReport {
  status: "success"
  formatLabel: string
  counts: ImportCounts
  degraded: ImportWarning[]
  ignored: ImportWarning[]
  notices: ImportWarning[]
}

export interface ImportFailureReport {
  status: "failure"
  code: string
  title: string
  message: string
}

export type ImportReport = ImportSuccessReport | ImportFailureReport

const failureMessages: Record<ImportFailureCode, string> = {
  "unsupported-format": "无法识别该文件格式。",
  "input-too-large": "文件超过 8 MB 的文本导入限制。",
  "empty-document": "文件中没有可导入的主题。",
  "malformed-input": "文件结构无效，请检查文件后重试。",
  "import-failed": "导入过程中发生错误，请检查文件后重试。",
}

export function createImportSuccessReport(
  formatLabel: string,
  result: ImportResult,
): ImportSuccessReport {
  const nodes = Object.values(result.document.nodes)
  return {
    status: "success",
    formatLabel,
    counts: {
      roots: result.document.roots.length,
      nodes: nodes.length,
      notes: nodes.filter((node) => node.notesMarkdown.trim()).length,
      links: nodes.reduce(
        (count, node) =>
          count +
          node.text.marks.filter((mark) => Boolean(mark.href)).length +
          countMarkdownLinks(node.notesMarkdown),
        0,
      ),
      folded: nodes.filter((node) => node.folded).length,
    },
    degraded: result.warnings.filter(
      (warning) => warning.kind === "degraded",
    ),
    ignored: result.warnings.filter(
      (warning) => warning.kind === "ignored",
    ),
    notices: result.warnings.filter(
      (warning) => warning.kind === "notice",
    ),
  }
}

export function createImportFailureReport(
  error: unknown,
): ImportFailureReport {
  if (error instanceof ImportFailure) {
    return {
      status: "failure",
      code: error.code,
      title: "无法导入文件",
      message: failureMessages[error.code],
    }
  }
  return {
    status: "failure",
    code: "import-failed",
    title: "无法导入文件",
    message: "导入过程中发生错误，请检查文件后重试。",
  }
}
