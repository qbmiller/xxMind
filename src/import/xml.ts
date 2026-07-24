import { ImportFailure } from "./types"
import { sanitizeHref } from "./model"

export function hasXmlRoot(text: string, rootName: string): boolean {
  let candidate = text.replace(/^\uFEFF/, "").trimStart()
  while (true) {
    const prefix = candidate.match(
      /^(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->)\s*/,
    )
    if (!prefix) {
      break
    }
    candidate = candidate.slice(prefix[0].length)
  }
  return new RegExp(`^<${rootName}(?:\\s|>)`, "i").test(candidate)
}

export function parseXmlDocument(
  text: string,
  expectedRoot: string,
): XMLDocument {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) {
    throw new ImportFailure(
      "malformed-input",
      "文件包含不允许的 XML 声明。",
    )
  }
  const document = new DOMParser().parseFromString(
    text,
    "application/xml",
  )
  if (
    document.querySelector("parsererror") ||
    document.documentElement.localName.toLowerCase() !==
      expectedRoot.toLowerCase()
  ) {
    throw new ImportFailure(
      "malformed-input",
      `文件不是有效的 ${expectedRoot} 文档。`,
    )
  }
  return document
}

export function directChildren(
  element: Element,
  localName?: string,
): Element[] {
  return [...element.children].filter(
    (child) =>
      !localName ||
      child.localName.toLowerCase() === localName.toLowerCase(),
  )
}

export function elementText(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, " ").trim() ?? ""
}

export function richContentToMarkdown(
  element: Element,
  onUnsafeLink?: () => void,
): string {
  const body =
    [...element.getElementsByTagName("*")].find(
      (child) => child.localName.toLowerCase() === "body",
    ) ?? element
  return renderChildren(body, onUnsafeLink)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function renderChildren(
  element: Element,
  onUnsafeLink?: () => void,
): string {
  return [...element.childNodes]
    .map((node) => renderNode(node, onUnsafeLink))
    .join("")
}

function renderNode(node: Node, onUnsafeLink?: () => void): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent?.replace(/\s+/g, " ") ?? ""
  }
  if (!(node instanceof Element)) {
    return ""
  }
  const content = renderChildren(node, onUnsafeLink)
  switch (node.localName.toLowerCase()) {
    case "p":
    case "div":
      return `${content.trim()}\n\n`
    case "br":
      return "\n"
    case "b":
    case "strong":
      return content.trim() ? `**${content.trim()}**` : ""
    case "i":
    case "em":
      return content.trim() ? `*${content.trim()}*` : ""
    case "code":
      return content.trim() ? `\`${content.trim()}\`` : ""
    case "li":
      return `- ${content.trim()}\n`
    case "ul":
    case "ol":
      return `\n${content}\n`
    case "a": {
      const rawHref = node.getAttribute("href")
      const href = sanitizeHref(rawHref)
      if (rawHref && !href) {
        onUnsafeLink?.()
      }
      return href ? `[${content.trim()}](${href})` : content
    }
    case "script":
    case "style":
      return ""
    default:
      return content
  }
}
