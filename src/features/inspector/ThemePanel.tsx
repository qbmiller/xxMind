import type { DocumentTheme } from "../../domain/document/types"
import { builtInThemes } from "./themes"

interface ThemePanelProps {
  currentTheme: DocumentTheme
  onThemeChange: (theme: DocumentTheme) => void
}

export function ThemePanel({
  currentTheme,
  onThemeChange,
}: ThemePanelProps) {
  return (
    <section className="inspector-panel" aria-label="文档主题">
      <p className="inspector-panel__eyebrow">内置主题</p>
      <div className="theme-list" role="radiogroup" aria-label="选择文档主题">
        {builtInThemes.map((theme) => {
          const selected = theme.id === currentTheme.id
          return (
            <button
              key={theme.id}
              className={["theme-option", selected ? "is-selected" : ""]
                .filter(Boolean)
                .join(" ")}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onThemeChange(theme)}
            >
              <span
                className="theme-option__preview"
                style={{ backgroundColor: theme.canvasColor }}
                aria-hidden="true"
              >
                <span
                  style={{
                    backgroundColor: theme.rootStyle.backgroundColor,
                    borderColor: theme.rootStyle.borderColor,
                  }}
                />
                <i style={{ backgroundColor: theme.nodeStyle.branchColor }} />
              </span>
              <span>{theme.name}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
