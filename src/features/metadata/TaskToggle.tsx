import type { MindNode } from "../../domain/document/types"

interface TaskToggleProps {
  task: MindNode["task"]
  disabled: boolean
  onChange: (task: MindNode["task"]) => void
}

const options: Array<{
  label: string
  value: "none" | "incomplete" | "completed"
}> = [
  { label: "非任务", value: "none" },
  { label: "待完成", value: "incomplete" },
  { label: "已完成", value: "completed" },
]

export function TaskToggle({
  task,
  disabled,
  onChange,
}: TaskToggleProps) {
  const value = task
    ? task.completed
      ? "completed"
      : "incomplete"
    : "none"

  return (
    <div
      className="segmented-control task-toggle"
      role="radiogroup"
      aria-label="任务状态"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-label={option.label}
          aria-checked={value === option.value}
          disabled={disabled}
          onClick={() =>
            onChange(
              option.value === "none"
                ? null
                : { completed: option.value === "completed" },
            )
          }
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
