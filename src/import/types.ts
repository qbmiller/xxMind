import type { MindDocument } from "../domain/document/types"

export type ImportCapability =
  | "hierarchy"
  | "notes"
  | "links"
  | "folded"
  | "styles"

export interface ImportInput {
  fileName: string
  text: string
  mediaType?: string
}

export interface ImportWarning {
  code: string
  kind: "degraded" | "ignored" | "notice"
  message: string
  nodeId?: string
}

export interface ImportResult {
  document: MindDocument
  warnings: ImportWarning[]
}

export interface ImportAdapter {
  id: string
  label: string
  extensions: string[]
  capabilities: ImportCapability[]
  detect(input: ImportInput): Promise<number>
  import(input: ImportInput): Promise<ImportResult>
}

export interface SelectedImport {
  adapter: ImportAdapter
  result: ImportResult
}

export type ImportFailureCode =
  | "unsupported-format"
  | "input-too-large"
  | "empty-document"
  | "malformed-input"
  | "import-failed"

export class ImportFailure extends Error {
  readonly code: ImportFailureCode
  readonly internalCause?: unknown

  constructor(
    code: ImportFailureCode,
    message: string,
    internalCause?: unknown,
  ) {
    super(message)
    this.name = "ImportFailure"
    this.code = code
    this.internalCause = internalCause
  }
}
