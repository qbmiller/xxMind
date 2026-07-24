import type { MindDocument, TextMark } from "./types"

export function replaceDocumentSearchText(
  document: MindDocument,
  query: string,
  replacement: string,
  nodeIds?: Iterable<string>,
): MindDocument {
  if (!query) {
    return document
  }

  const next = structuredClone(document)
  const includedNodeIds = nodeIds ? new Set(nodeIds) : null

  for (const node of Object.values(next.nodes)) {
    if (includedNodeIds && !includedNodeIds.has(node.id)) {
      continue
    }
    const textReplacement = replaceMarkedText(
      node.text.plainText,
      node.text.marks,
      query,
      replacement,
    )
    node.text.plainText = textReplacement.text
    node.text.marks = textReplacement.marks.map((mark) => ({
      ...mark,
      href: mark.href
        ? replaceAllLiteral(mark.href, query, replacement)
        : undefined,
    }))
    node.notesMarkdown = replaceAllLiteral(
      node.notesMarkdown,
      query,
      replacement,
    )
  }

  return next
}

function replaceMarkedText(
  text: string,
  marks: TextMark[],
  query: string,
  replacement: string,
): { text: string; marks: TextMark[] } {
  const matches = findLiteralMatches(text, query)
  if (matches.length === 0) {
    return { text, marks }
  }

  return {
    text: replaceAllLiteral(text, query, replacement),
    marks: marks.map((mark) => ({
      ...mark,
      from: mapTextPosition(mark.from, "start", matches, replacement.length),
      to: mapTextPosition(mark.to, "end", matches, replacement.length),
    })),
  }
}

function findLiteralMatches(
  value: string,
  query: string,
): Array<{ start: number; end: number }> {
  const matches: Array<{ start: number; end: number }> = []
  const normalizedValue = normalize(value)
  const normalizedQuery = normalize(query)
  let offset = 0

  while (normalizedQuery && offset <= normalizedValue.length) {
    const index = normalizedValue.indexOf(normalizedQuery, offset)
    if (index < 0) {
      break
    }
    matches.push({ start: index, end: index + query.length })
    offset = index + Math.max(query.length, 1)
  }
  return matches
}

function mapTextPosition(
  position: number,
  bias: "start" | "end",
  matches: Array<{ start: number; end: number }>,
  replacementLength: number,
): number {
  let delta = 0
  for (const match of matches) {
    if (position <= match.start) {
      return position + delta
    }
    const matchDelta = replacementLength - (match.end - match.start)
    if (position < match.end) {
      return (
        match.start +
        delta +
        (bias === "end" ? replacementLength : 0)
      )
    }
    delta += matchDelta
  }
  return position + delta
}

function replaceAllLiteral(
  value: string,
  query: string,
  replacement: string,
): string {
  return value.replace(
    new RegExp(escapeRegExp(query), "giu"),
    () => replacement,
  )
}

function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase("zh-CN")
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}
