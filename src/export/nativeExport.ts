import { invoke } from "@tauri-apps/api/core"
import { save } from "@tauri-apps/plugin-dialog"
import type { HtmlExportFile } from "./html/model"

interface NativeFileSaveOptions {
  title: string
  defaultPath: string
  extension: string
  mediaType: string
  bytes: Uint8Array
  attachments?: HtmlExportFile[]
}

export async function saveNativeExportFile(
  options: NativeFileSaveOptions,
): Promise<boolean> {
  const destination = await save({
    title: options.title,
    defaultPath: options.defaultPath,
    filters: [
      {
        name: options.mediaType,
        extensions: [options.extension.replace(/^\./, "")],
      },
    ],
  })
  if (!destination) {
    return false
  }
  await writeWithConfirmation("write_export_file", destination, {
    bytes: Array.from(options.bytes),
    sidecars: (options.attachments ?? []).map((file) => ({
      path: file.path,
      bytes: Array.from(file.bytes),
    })),
  })
  return true
}

export async function saveNativeHtmlExport(
  defaultPath: string,
  files: HtmlExportFile[],
): Promise<boolean> {
  const destination = await save({
    title: "选择 HTML 导出文件夹",
    defaultPath,
  })
  if (!destination) {
    return false
  }
  await writeWithConfirmation("write_html_export", destination, {
    files: files.map((file) => ({
      path: file.path,
      bytes: Array.from(file.bytes),
    })),
  })
  return true
}

export function exportFileName(title: string, extension: string): string {
  const safeTitle =
    title
      .replace(/[\\/:*?"<>|]/g, "-")
      .replace(/\s+/g, " ")
      .trim() || "未命名导图"
  return `${safeTitle}${extension}`
}

async function writeWithConfirmation(
  command: "write_export_file" | "write_html_export",
  destination: string,
  request: Record<string, unknown>,
): Promise<void> {
  try {
    await invoke(command, {
      request: { destination, replace: false, ...request },
    })
  } catch (error) {
    if (
      !String(error).includes("destination already exists") ||
      !window.confirm("目标已存在。替换后无法恢复，是否继续？")
    ) {
      throw error
    }
    await invoke(command, {
      request: { destination, replace: true, ...request },
    })
  }
}
