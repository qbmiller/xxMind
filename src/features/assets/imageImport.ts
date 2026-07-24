import type { AssetRecord } from "../../domain/document/types"
import type { NativeAsset } from "../../io/nativeDocument"

export interface ImportedImage {
  asset: AssetRecord
  nativeAsset: NativeAsset
}

const imageExtensions: Record<string, string> = {
  "image/avif": "avif",
  "image/gif": "gif",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/svg+xml": "svg",
  "image/webp": "webp",
}

export async function importImageFile(file: File): Promise<ImportedImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error(`Unsupported image type: ${file.type || "unknown"}`)
  }
  const bytes = new Uint8Array(await readFileBuffer(file))
  const hash = await sha256(bytes)
  const extension = imageExtensions[file.type] ?? safeExtension(file.name)
  const fileName = safeFileName(file.name, extension)

  return {
    asset: {
      id: hash,
      mediaType: file.type,
      fileName,
      byteLength: bytes.byteLength,
      sha256: hash,
    },
    nativeAsset: {
      path: `assets/${hash}.${extension}`,
      bytes: Array.from(bytes),
    },
  }
}

export function nativeAssetObjectUrl(
  asset: AssetRecord,
  nativeAsset: NativeAsset,
): string {
  return URL.createObjectURL(
    new Blob([new Uint8Array(nativeAsset.bytes)], { type: asset.mediaType }),
  )
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes as BufferSource,
  )
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}

function safeFileName(fileName: string, extension: string): string {
  const baseName =
    fileName.replace(/\\/g, "/").split("/").pop()?.replace(/[\0-\x1f]/g, "") ??
    ""
  return baseName || `image.${extension}`
}

function safeExtension(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase()
  return extension?.match(/^[a-z0-9]{1,8}$/) ? extension : "bin"
}

function readFileBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === "function") {
    return file.arrayBuffer()
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read image"))
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result)
      } else {
        reject(new Error("Image reader returned an unexpected result"))
      }
    }
    reader.readAsArrayBuffer(file)
  })
}
