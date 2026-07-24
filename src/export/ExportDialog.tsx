import { Download, X } from "lucide-react"
import { useState } from "react"
import type {
  ExportScope,
  ExportWarning,
  PdfPageMode,
  VisualExportFormat,
} from "./types"
import "./export.css"

export type ExportFormat =
  | "markdown"
  | "opml"
  | "freemind"
  | VisualExportFormat
  | "html"

export interface ExportRequest {
  format: ExportFormat
  scope: ExportScope
  transparent: boolean
  pdfPageMode: PdfPageMode
}

interface ExportDialogProps {
  selectedNodeCount: number
  onClose: () => void
  onExport: (request: ExportRequest) => Promise<ExportWarning[] | null>
}

const formats: Array<{ id: ExportFormat; label: string }> = [
  { id: "markdown", label: "Markdown" },
  { id: "opml", label: "OPML" },
  { id: "freemind", label: "FreeMind" },
  { id: "svg", label: "SVG" },
  { id: "png", label: "PNG" },
  { id: "pdf", label: "PDF" },
  { id: "html", label: "HTML" },
]

export function ExportDialog({
  selectedNodeCount,
  onClose,
  onExport,
}: ExportDialogProps) {
  const [format, setFormat] = useState<ExportFormat>("html")
  const [scope, setScope] = useState<ExportScope>("canvas")
  const [transparent, setTransparent] = useState(false)
  const [pdfPageMode, setPdfPageMode] =
    useState<PdfPageMode>("single-page")
  const [warnings, setWarnings] = useState<ExportWarning[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const isVisual = ["svg", "png", "pdf"].includes(format)
  const canTransparent = format === "svg" || format === "png"

  const submit = async () => {
    setPending(true)
    setError(null)
    setWarnings(null)
    try {
      const result = await onExport({
        format,
        scope,
        transparent,
        pdfPageMode,
      })
      if (result) {
        setWarnings(result)
      }
    } catch {
      setError("导出失败，请检查目标位置后重试。")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="export-dialog-backdrop">
      <section
        className="export-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="导出导图"
      >
        <header className="export-dialog__header">
          <div>
            <h2>导出导图</h2>
            <p>文件仅写入你选择的本地位置</p>
          </div>
          <button
            className="icon-button"
            type="button"
            title="关闭"
            aria-label="关闭"
            onClick={onClose}
          >
            <X size={17} aria-hidden="true" />
          </button>
        </header>
        <div className="export-dialog__body">
          <label className="export-field">
            <span>格式</span>
            <select
              value={format}
              onChange={(event) =>
                setFormat(event.target.value as ExportFormat)
              }
            >
              {formats.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.label}
                </option>
              ))}
            </select>
          </label>
          {isVisual ? (
            <fieldset className="export-field export-segment">
              <legend>范围</legend>
              <button
                className={scope === "canvas" ? "is-active" : ""}
                type="button"
                onClick={() => setScope("canvas")}
              >
                整个画布
              </button>
              <button
                className={scope === "selection" ? "is-active" : ""}
                type="button"
                disabled={selectedNodeCount === 0}
                onClick={() => setScope("selection")}
              >
                已选节点
              </button>
            </fieldset>
          ) : null}
          {canTransparent ? (
            <label className="export-check">
              <input
                checked={transparent}
                type="checkbox"
                onChange={(event) => setTransparent(event.target.checked)}
              />
              <span>透明背景</span>
            </label>
          ) : null}
          {format === "pdf" ? (
            <fieldset className="export-field export-segment">
              <legend>页面</legend>
              <button
                className={
                  pdfPageMode === "single-page" ? "is-active" : ""
                }
                type="button"
                onClick={() => setPdfPageMode("single-page")}
              >
                单页
              </button>
              <button
                className={
                  pdfPageMode === "paginated" ? "is-active" : ""
                }
                type="button"
                onClick={() => setPdfPageMode("paginated")}
              >
                分页
              </button>
            </fieldset>
          ) : null}
          {warnings ? (
            <section className="export-result" aria-live="polite">
              <strong>导出完成</strong>
              {warnings.length > 0 ? (
                <ul>
                  {warnings.map((warning, index) => (
                    <li key={`${warning.code}-${index}`}>
                      {warning.message}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>已写入所选位置。</p>
              )}
            </section>
          ) : null}
          {error ? (
            <p className="export-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <footer className="export-dialog__footer">
          <button
            className="export-submit"
            disabled={pending}
            type="button"
            onClick={() => void submit()}
          >
            <Download size={16} aria-hidden="true" />
            {pending ? "正在导出" : "选择位置并导出"}
          </button>
        </footer>
      </section>
    </div>
  )
}
