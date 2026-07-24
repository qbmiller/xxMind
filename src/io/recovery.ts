import { invoke } from "@tauri-apps/api/core"
import type { MindDocument } from "../domain/document/types"
import {
  saveNativeDocument,
  type NativeAsset,
} from "./nativeDocument"

export interface FileFingerprint {
  byteLength: number
  modifiedUnixMs: number
  sha256: string
}

export interface RecoveryWriteRequest {
  key: string
  sourcePath: string | null
  sourceFingerprint: FileFingerprint | null
  writtenAtUnixMs: number
  document: MindDocument
}

export interface RecoveryRecord extends RecoveryWriteRequest {}

export async function fingerprintNativeDocument(
  path: string,
): Promise<FileFingerprint | null> {
  return invoke<FileFingerprint | null>("fingerprint_document", { path })
}

export async function writeNativeRecovery(
  request: RecoveryWriteRequest,
): Promise<void> {
  await invoke("write_recovery", { request })
}

export async function listNativeRecoveries(): Promise<RecoveryRecord[]> {
  return invoke<RecoveryRecord[]>("list_recoveries")
}

export async function removeNativeRecovery(key: string): Promise<void> {
  await invoke("remove_recovery", { key })
}

export function createNativeDocumentGateway(
  assets: () => NativeAsset[],
) {
  return {
    async saveDocument(path: string, document: MindDocument) {
      await saveNativeDocument(path, document, assets())
      const fingerprint = await fingerprintNativeDocument(path)
      if (!fingerprint) {
        throw new Error("The saved document could not be fingerprinted")
      }
      return fingerprint
    },
    writeRecovery: writeNativeRecovery,
    removeRecovery: removeNativeRecovery,
    fingerprint: fingerprintNativeDocument,
  }
}
