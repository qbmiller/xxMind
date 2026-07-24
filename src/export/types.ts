import type { MindDocument } from "../domain/document/types"

export type ExportWarningKind = "degraded" | "ignored" | "notice"

export interface ExportWarning {
  code: string
  kind: ExportWarningKind
  message: string
}

export interface StructuredExportInput {
  document: MindDocument
  assets?: Record<string, Uint8Array>
}

export interface StructuredExportAttachment {
  path: string
  bytes: Uint8Array
}

export interface StructuredExportResult {
  content: string
  mediaType: string
  fileExtension: string
  warnings: ExportWarning[]
  attachments: StructuredExportAttachment[]
}

export interface StructuredExporter {
  id: string
  label: string
  fileExtension: string
  mediaType: string
  export(input: StructuredExportInput): Promise<StructuredExportResult>
}

export type VisualExportFormat = "svg" | "png" | "pdf"
export type ExportScope = "canvas" | "selection"
export type PdfPageMode = "single-page" | "paginated"

export interface VisualExportOptions {
  format: VisualExportFormat
  scope: ExportScope
  selectedNodeIds?: string[]
  transparent?: boolean
  pdfPageMode?: PdfPageMode
  scale?: number
}

export interface VisualExportResult {
  data: string | Uint8Array
  mediaType: string
  fileExtension: string
  width: number
  height: number
  pageCount: number
  warnings: ExportWarning[]
}
