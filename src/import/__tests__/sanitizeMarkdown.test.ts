import { describe, expect, it, vi } from "vitest"
import {
  countMarkdownLinks,
  sanitizeMarkdown,
} from "../markdown/sanitizeMarkdown"

describe("Markdown sanitization", () => {
  it("does not let visible text from an unsafe link become a new link", () => {
    const onIssue = vi.fn()
    const sanitized = sanitizeMarkdown(
      String.raw`[\[第二层\](javascript:alert(2))](javascript:alert(1))`,
      onIssue,
    )

    expect(countMarkdownLinks(sanitized)).toBe(0)
    expect(onIssue).toHaveBeenCalledWith("unsafe-link")
    expect(sanitizeMarkdown(sanitized, vi.fn())).toBe(sanitized)
  })
})
