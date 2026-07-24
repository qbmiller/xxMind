import { freemindImporter } from "./freemind/freemindImporter"
import { markdownImporter } from "./markdown/markdownImporter"
import { opmlImporter } from "./opml/opmlImporter"
import {
  ImportFailure,
  type ImportAdapter,
  type ImportInput,
  type SelectedImport,
} from "./types"

export const MAX_IMPORT_TEXT_BYTES = 8 * 1024 * 1024
const MINIMUM_CONFIDENCE = 0.25

export class ImportAdapterRegistry {
  private readonly adapters = new Map<string, ImportAdapter>()

  constructor(adapters: ImportAdapter[] = []) {
    for (const adapter of adapters) {
      this.register(adapter)
    }
  }

  register(adapter: ImportAdapter): void {
    if (this.adapters.has(adapter.id)) {
      throw new Error(`Duplicate import adapter id: ${adapter.id}`)
    }
    this.adapters.set(adapter.id, adapter)
  }

  list(): ImportAdapter[] {
    return [...this.adapters.values()]
  }

  async select(input: ImportInput): Promise<ImportAdapter> {
    validateInputSize(input)
    const detected = await Promise.all(
      this.list().map(async (adapter, order) => ({
        adapter,
        order,
        confidence: clampConfidence(await adapter.detect(input)),
      })),
    )
    detected.sort(
      (left, right) =>
        right.confidence - left.confidence || left.order - right.order,
    )
    const selected = detected[0]
    if (!selected || selected.confidence < MINIMUM_CONFIDENCE) {
      throw new ImportFailure(
        "unsupported-format",
        "无法识别该文件格式。",
      )
    }
    return selected.adapter
  }

  async import(input: ImportInput): Promise<SelectedImport> {
    const adapter = await this.select(input)
    try {
      return {
        adapter,
        result: await adapter.import(input),
      }
    } catch (error) {
      if (error instanceof ImportFailure) {
        throw error
      }
      throw new ImportFailure(
        "import-failed",
        "文件导入失败，请检查文件内容。",
        error,
      )
    }
  }
}

export function createDefaultImportRegistry(): ImportAdapterRegistry {
  return new ImportAdapterRegistry([
    markdownImporter,
    opmlImporter,
    freemindImporter,
  ])
}

function validateInputSize(input: ImportInput): void {
  if (new TextEncoder().encode(input.text).byteLength > MAX_IMPORT_TEXT_BYTES) {
    throw new ImportFailure(
      "input-too-large",
      "文件超过 8 MB 的文本导入限制。",
    )
  }
}

function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }
  return Math.max(0, Math.min(1, value))
}
