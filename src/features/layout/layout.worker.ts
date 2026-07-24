/// <reference lib="webworker" />

import { layoutMindDocument } from "./elkAdapter"
import type {
  LayoutWorkerRequest,
  LayoutWorkerResponse,
} from "./types"

const worker = self as unknown as DedicatedWorkerGlobalScope

worker.onmessage = (event: MessageEvent<LayoutWorkerRequest>) => {
  const { requestId, document } = event.data
  void layoutMindDocument(document)
    .then((result) => {
      worker.postMessage({
        requestId,
        result,
      } satisfies LayoutWorkerResponse)
    })
    .catch((error: unknown) => {
      worker.postMessage({
        requestId,
        error: error instanceof Error ? error.message : String(error),
      } satisfies LayoutWorkerResponse)
    })
}
