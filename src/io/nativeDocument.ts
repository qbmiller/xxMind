import { invoke } from "@tauri-apps/api/core"
import {
  parseMindDocument,
} from "../domain/document/schema"
import type { MindDocument } from "../domain/document/types"

export interface NativeAsset {
  path: string
  bytes: number[]
}

export interface NativeManifest {
  formatVersion: number
  applicationVersion: string
  documentId: string
  savedAtUnixMs: number
}

export interface OpenedNativeDocument {
  manifest: NativeManifest
  document: MindDocument
  assets: NativeAsset[]
}

interface OpenDocumentResponse {
  manifest: NativeManifest
  document: unknown
  assets: NativeAsset[]
}

export async function openNativeDocument(
  path: string,
): Promise<OpenedNativeDocument> {
  const opened = await invoke<OpenDocumentResponse>("open_document", { path })
  return {
    ...opened,
    document: parseMindDocument(opened.document),
  }
}

export async function saveNativeDocument(
  path: string,
  document: MindDocument,
  assets: NativeAsset[],
): Promise<NativeManifest> {
  const validated = parseMindDocument(document)
  return invoke<NativeManifest>("save_document", {
    request: {
      path,
      documentId: validated.id,
      document: validated,
      assets,
    },
  })
}
