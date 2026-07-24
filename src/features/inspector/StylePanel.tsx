import type {
  MindDocument,
  NodeStyle,
} from "../../domain/document/types"
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Circle,
  Minus,
  Square,
  Type,
} from "lucide-react"

interface StylePanelProps {
  document: MindDocument
  selectedNodeIds: string[]
  onChange: (patch: NodeStyle) => void
}

export function StylePanel({
  document,
  selectedNodeIds,
  onChange,
}: StylePanelProps) {
  const selectedNode = document.nodes[selectedNodeIds[0]]
  if (!selectedNode) {
    return (
      <section className="inspector-panel" aria-label="样式设置">
        <p className="inspector-panel__eyebrow">文档样式</p>
        <p className="inspector-panel__hint">选择节点以设置局部样式</p>
      </section>
    )
  }

  const root = document.roots.some((item) => item.nodeId === selectedNode.id)
  const inherited = root ? document.theme.rootStyle : document.theme.nodeStyle
  const style = { ...inherited, ...selectedNode.style }

  return (
    <section className="inspector-panel" aria-label="样式设置">
      <p className="inspector-panel__eyebrow">
        节点样式 · {selectedNodeIds.length} 个
      </p>

      <fieldset className="control-group">
        <legend>形状</legend>
        <div className="segmented-control" role="radiogroup" aria-label="节点形状">
          {shapeOptions.map((option) => {
            const Icon = option.icon
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-label={option.label}
                aria-checked={style.shape === option.value}
                title={option.label}
                onClick={() => onChange({ shape: option.value })}
              >
                <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="control-group">
        <legend>文字</legend>
        <div className="inspector-control-row">
          <button
            className={[
              "format-button",
              (style.fontWeight ?? 400) >= 600 ? "is-active" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            type="button"
            aria-label="粗体"
            aria-pressed={(style.fontWeight ?? 400) >= 600}
            onClick={() =>
              onChange({ fontWeight: (style.fontWeight ?? 400) >= 600 ? 400 : 700 })
            }
          >
            B
          </button>
          <label className="number-field">
            <span className="sr-only">字号</span>
            <input
              type="number"
              min={8}
              max={72}
              value={style.fontSize ?? 13}
              onChange={(event) =>
                onChange({ fontSize: Number(event.currentTarget.value) })
              }
            />
            <span>pt</span>
          </label>
          <div className="segmented-control segmented-control--compact">
            {alignmentOptions.map((option) => {
              const Icon = option.icon
              return (
                <button
                  key={option.value}
                  type="button"
                  title={option.label}
                  aria-label={option.label}
                  aria-pressed={(style.textAlign ?? "center") === option.value}
                  onClick={() => onChange({ textAlign: option.value })}
                >
                  <Icon size={14} aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </div>
      </fieldset>

      <fieldset className="control-group">
        <legend>颜色</legend>
        <div className="color-controls">
          <label>
            <span>文字</span>
            <input
              type="color"
              value={style.color ?? "#33363d"}
              onChange={(event) => onChange({ color: event.currentTarget.value })}
            />
          </label>
          <label>
            <span>填充</span>
            <input
              type="color"
              value={style.backgroundColor ?? document.theme.canvasColor}
              onChange={(event) =>
                onChange({ backgroundColor: event.currentTarget.value })
              }
            />
          </label>
          <label>
            <span>分支</span>
            <input
              type="color"
              value={style.branchColor ?? "#55b5dc"}
              onChange={(event) =>
                onChange({ branchColor: event.currentTarget.value })
              }
            />
          </label>
        </div>
      </fieldset>

      <label className="select-field">
        <span>分支线型</span>
        <select
          value={style.branchStyle ?? "curve"}
          onChange={(event) =>
            onChange({
              branchStyle: event.currentTarget.value as NonNullable<
                NodeStyle["branchStyle"]
              >,
            })
          }
        >
          <option value="curve">曲线</option>
          <option value="elbow">直角</option>
          <option value="straight">直线</option>
        </select>
      </label>
    </section>
  )
}

const shapeOptions = [
  { value: "text", label: "纯文字", icon: Type },
  { value: "underline", label: "下划线", icon: Minus },
  { value: "rounded-rectangle", label: "圆角矩形", icon: Square },
  { value: "rectangle", label: "矩形", icon: Square },
  { value: "ellipse", label: "椭圆", icon: Circle },
] as const

const alignmentOptions = [
  { value: "left", label: "左对齐", icon: AlignLeft },
  { value: "center", label: "居中", icon: AlignCenter },
  { value: "right", label: "右对齐", icon: AlignRight },
] as const
