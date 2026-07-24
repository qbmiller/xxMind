import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  Info,
  X,
} from "lucide-react"
import type {
  ImportReport,
  ImportSuccessReport,
} from "./report"
import type { ImportWarning } from "./types"
import "./import.css"

interface ImportReportDialogProps {
  report: ImportReport
  onClose: () => void
}

export function ImportReportDialog({
  report,
  onClose,
}: ImportReportDialogProps) {
  const title = report.status === "success" ? "导入完成" : report.title

  return (
    <div className="import-dialog-backdrop">
      <section
        className="import-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="import-dialog__header">
          <div className="import-dialog__title">
            {report.status === "success" ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <AlertTriangle size={20} aria-hidden="true" />
            )}
            <div>
              <h2>{title}</h2>
              {report.status === "success" ? (
                <p>{report.formatLabel} 文档已作为新导图打开</p>
              ) : null}
            </div>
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

        {report.status === "success" ? (
          <SuccessDetails report={report} />
        ) : (
          <p className="import-dialog__failure">{report.message}</p>
        )}
      </section>
    </div>
  )
}

function SuccessDetails({
  report,
}: {
  report: ImportSuccessReport
}) {
  const { counts } = report
  return (
    <div className="import-dialog__body">
      <dl className="import-counts" aria-label="导入统计">
        <ImportCount value={counts.nodes} label="个节点" />
        <ImportCount value={counts.roots} label="个根主题" />
        <ImportCount value={counts.notes} label="条备注" />
        <ImportCount value={counts.links} label="个链接" />
        <ImportCount value={counts.folded} label="个折叠节点" />
      </dl>
      <WarningGroup
        title="已降级"
        warnings={report.degraded}
        icon={<FileWarning size={15} aria-hidden="true" />}
      />
      <WarningGroup
        title="已忽略"
        warnings={report.ignored}
        icon={<AlertTriangle size={15} aria-hidden="true" />}
      />
      <WarningGroup
        title="提示"
        warnings={report.notices}
        icon={<Info size={15} aria-hidden="true" />}
      />
    </div>
  )
}

function ImportCount({
  value,
  label,
}: {
  value: number
  label: string
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value} {label}
      </dd>
    </div>
  )
}

function WarningGroup({
  title,
  warnings,
  icon,
}: {
  title: string
  warnings: ImportWarning[]
  icon: React.ReactNode
}) {
  if (warnings.length === 0) {
    return null
  }
  return (
    <section className="import-warning-group">
      <h3>
        {icon}
        {title}
      </h3>
      <ul>
        {warnings.map((warning, index) => (
          <li key={`${warning.code}-${index}`}>{warning.message}</li>
        ))}
      </ul>
    </section>
  )
}
