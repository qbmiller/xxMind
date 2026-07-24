import { describe, expect, it } from "vitest"
import { createMindDocument } from "../../domain/document/factory"
import {
  ImportAdapterRegistry,
  createDefaultImportRegistry,
} from "../registry"
import {
  type ImportAdapter,
  type ImportInput,
} from "../types"

function adapter(
  id: string,
  confidence: (input: ImportInput) => number,
): ImportAdapter {
  return {
    id,
    label: id,
    extensions: [`.${id}`],
    capabilities: [],
    detect: async (input) => confidence(input),
    import: async () => ({
      document: createMindDocument({
        documentId: `doc-${id}`,
        rootId: `root-${id}`,
      }),
      warnings: [],
    }),
  }
}

describe("ImportAdapterRegistry", () => {
  it("chooses by inspected content instead of trusting the extension", async () => {
    const registry = new ImportAdapterRegistry([
      adapter("markdown", (input) =>
        input.text.startsWith("# ") ? 0.95 : 0.1,
      ),
      adapter("opml", (input) =>
        input.text.includes("<opml") ? 0.98 : 0.2,
      ),
    ])

    const selected = await registry.select({
      fileName: "misleading.opml",
      text: "# Markdown content",
    })

    expect(selected.id).toBe("markdown")
  })

  it("rejects duplicate adapter ids and unsupported content", async () => {
    const duplicate = adapter("markdown", () => 0)
    expect(
      () => new ImportAdapterRegistry([duplicate, duplicate]),
    ).toThrow(/duplicate/i)

    const registry = new ImportAdapterRegistry([duplicate])
    await expect(
      registry.select({
        fileName: "unknown.bin",
        text: "not a supported document",
      }),
    ).rejects.toMatchObject({
      code: "unsupported-format",
    })
  })

  it("registers the three built-in text importers", () => {
    expect(
      createDefaultImportRegistry()
        .list()
        .map((candidate) => candidate.id),
    ).toEqual(["markdown", "opml", "freemind"])
  })

  it("does not mistake embedded XML examples for an XML document", async () => {
    const selected = await createDefaultImportRegistry().select({
      fileName: "format-notes.md",
      text: "# FreeMind 示例\n\n```xml\n<map><node TEXT=\"示例\" /></map>\n```\n",
    })

    expect(selected.id).toBe("markdown")
  })
})
