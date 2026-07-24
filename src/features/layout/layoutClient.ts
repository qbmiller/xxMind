import type { MindDocument } from "../../domain/document/types"
import type {
  LayoutResult,
  LayoutWorkerRequest,
  LayoutWorkerResponse,
} from "./types"

let workerClient: LayoutWorkerClient | null = null

export function requestDocumentLayout(
  document: MindDocument,
): Promise<LayoutResult> {
  if (typeof Worker === "undefined") {
    return import("./elkAdapter").then(({ layoutMindDocument }) =>
      layoutMindDocument(document),
    )
  }
  workerClient ??= new LayoutWorkerClient()
  return workerClient.layout(document)
}

class LayoutWorkerClient {
  private readonly worker = new Worker(
    new URL("./layout.worker.ts", import.meta.url),
    { type: "module" },
  )
  private nextRequestId = 1
  private readonly pending = new Map<
    number,
    {
      resolve: (result: LayoutResult) => void
      reject: (error: Error) => void
    }
  >()

  constructor() {
    this.worker.onmessage = (event: MessageEvent<LayoutWorkerResponse>) => {
      const pending = this.pending.get(event.data.requestId)
      if (!pending) {
        return
      }
      this.pending.delete(event.data.requestId)
      if (event.data.result) {
        pending.resolve(event.data.result)
      } else {
        pending.reject(new Error(event.data.error ?? "Layout failed"))
      }
    }
  }

  layout(document: MindDocument): Promise<LayoutResult> {
    const requestId = this.nextRequestId++
    return new Promise((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject })
      this.worker.postMessage({
        requestId,
        document,
      } satisfies LayoutWorkerRequest)
    })
  }
}
