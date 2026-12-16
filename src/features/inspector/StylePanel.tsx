import type {
  ImagePosition,
  LayoutDirection,
  MindDocument,
  NodeImage,
  NodeStyle,
} from "../../domain/document/types"
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Columns2,
  Circle,
  Square,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Rows2,
} from "lucide-react"

interface StylePanelProps {
  document: MindDocument
  selectedNodeIds: string[]
  onChange: (patch: NodeStyle) => void
  onImageChange: (
    patch: Partial<Pick<NodeImage, "position" | "width">>,
  ) => void
  onRootLayoutChange?: (layout: LayoutDirection) => void
}

export function StylePanel({
  document,
  selectedNodeIds,
  onChange,
  onImageChange,
  onRootLayoutChange,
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

  const root = document.roots.find((item) => item.nodeId === selectedNode.id)
  const inherited = root ? document.theme.rootStyle : document.theme.nodeStyle
  const style = { ...inherited, ...selectedNode.style }

  return (
    <section className="inspector-panel" aria-label="样式设置">
      <p className="inspector-panel__eyebrow">
        节点样式 · {selectedNodeIds.length} 个
      </p>

      {root ? (
        <fieldset className="control-group">
          <legend>布局</legend>
          <div
            className="segmented-control root-layout-control"
            role="radiogroup"
            aria-label="根主题布局"
          >
            {rootLayoutOptions.map((option) => {
              const Icon = option.icon
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-label={option.label}
                  aria-checked={root.layout === option.value}
                  title={option.label}
                  onClick={() => onRootLayoutChange?.(option.value)}
                >
                  <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
                </button>
              )
            })}
          </div>
        </fieldset>
      ) : null}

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

      {selectedNode.image ? (
        <fieldset className="control-group">
          <legend>图片</legend>
          <div
            className="segmented-control image-position-control"
            role="radiogroup"
            aria-label="图片位置"
          >
            {imagePositionOptions.map((option) => {
              const Icon = option.icon
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-label={option.label}
                  aria-checked={
                    selectedNode.image?.position === option.value
                  }
                  title={option.label}
                  onClick={() =>
                    onImageChange({ position: option.value })
                  }
                >
                  <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
                </button>
              )
            })}
          </div>
          <label className="image-width-field">
            <span>宽度</span>
            <span className="number-field">
              <input
                aria-label="图片宽度 px"
                type="number"
                min={48}
                max={480}
                step={10}
                value={selectedNode.image.width}
                onChange={(event) =>
                  onImageChange({
                    width: Math.max(
                      48,
                      Math.min(480, Number(event.currentTarget.value)),
                    ),
                  })
                }
              />
              <span>px</span>
            </span>
          </label>
        </fieldset>
      ) : null}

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
  { value: "rounded-rectangle", label: "圆角矩形", icon: Square },
  { value: "rectangle", label: "矩形", icon: Square },
  { value: "ellipse", label: "椭圆", icon: Circle },
] as const

const alignmentOptions = [
  { value: "left", label: "左对齐", icon: AlignLeft },
  { value: "center", label: "居中", icon: AlignCenter },
  { value: "right", label: "右对齐", icon: AlignRight },
] as const

const rootLayoutOptions: Array<{
  value: LayoutDirection
  label: string
  icon: typeof Columns2
}> = [
  { value: "balanced", label: "左右对称", icon: Columns2 },
  { value: "left", label: "全左", icon: PanelLeft },
  { value: "right", label: "全右", icon: PanelRight },
  { value: "down", label: "全下", icon: PanelBottom },
  { value: "vertical-balanced", label: "上下对称", icon: Rows2 },
]

const imagePositionOptions: Array<{
  value: ImagePosition
  label: string
  icon: typeof ArrowUp
}> = [
  { value: "top", label: "图片在上方", icon: ArrowUp },
  { value: "bottom", label: "图片在下方", icon: ArrowDown },
  { value: "left", label: "图片在左侧", icon: ArrowLeft },
  { value: "right", label: "图片在右侧", icon: ArrowRight },
]
