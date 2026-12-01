import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useAuthStore } from "@/store/auth.store";
import { ApiError } from "@/api/client";
import { assertExamOwner, requestExamExport, requestSubjectExport } from "./service";
import type { ExportOptions, SubjectExportOptions } from "./model";

const types: Record<string, { ext: string; mime: string }> = {
  "application/pdf": { ext: "pdf", mime: "application/pdf" },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  "application/vnd.ms-excel": { ext: "xls", mime: "application/vnd.ms-excel" },
};
export function exportFileMetadata(headers: Record<string, string>, url: string, mimeType?: string | null) {
  const normalized = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  const disposition = normalized["content-disposition"] ?? "";
  let suggested = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1] ?? /filename="([^"]+)"/i.exec(disposition)?.[1] ?? /filename=([^;]+)/i.exec(disposition)?.[1];
  try { if (suggested) suggested = decodeURIComponent(suggested); } catch { suggested = undefined; }
  const name = (suggested || new URL(url).pathname.split("/").pop() || "exam").split(/[\\/]/).pop()!.replace(/[^\p{L}\p{N}._ -]/gu, "_").replace(/^\.+/, "").trim() || "exam";
  const mime = (normalized["content-type"] || mimeType || "").split(";")[0]!.trim().toLowerCase();
  const extension = name.split(".").pop()?.toLowerCase();
  const format = types[mime] ?? ((!mime || mime === "application/octet-stream") ? Object.values(types).find(t => t.ext === extension) : undefined);
  if (!format) throw new Error("Không xác định được PDF/Excel từ Content-Type hoặc tên file server trả về. Không lưu file dưới định dạng giả định.");
  return { mime: format.mime, name: `${name.replace(/\.[^.]+$/, "").slice(0, 64) || "exam"}.${format.ext}` };
}
const active = new Set<string>();
export async function exportAndShareExam(owner: string, id: number, options: ExportOptions, onProgress?: (fraction: number | null) => void) {
  return downloadAndShare(owner, signal => requestExamExport(owner, id, options, signal), "Lưu hoặc chia sẻ đề thi", onProgress);
}
export async function exportAndShareSubject(owner: string, id: number, options: SubjectExportOptions, onProgress?: (fraction: number | null) => void) {
  return downloadAndShare(owner, signal => requestSubjectExport(owner, id, options, signal), "Lưu hoặc chia sẻ tài liệu ôn tập", onProgress);
}
async function downloadAndShare(owner: string, requestExport: (signal: AbortSignal) => ReturnType<typeof requestExamExport>,
  dialogTitle: string, onProgress?: (fraction: number | null) => void) {
  assertExamOwner(owner, true);
  if (active.has(owner)) throw new Error("Đang tải/chia sẻ đề. Vui lòng chờ.");
  active.add(owner);
  let temporary: string | null = null; let finalFile: string | null = null;
  let task: ReturnType<typeof FileSystem.createDownloadResumable> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancelled = false;
  const controller = new AbortController();
  const unsubscribe = useAuthStore.subscribe(() => {
    try { assertExamOwner(owner, true); } catch {
      cancelled = true; controller.abort(); void task?.cancelAsync().catch(() => {});
      if (temporary) void FileSystem.deleteAsync(temporary, { idempotent: true }).catch(() => {});
      if (finalFile) void FileSystem.deleteAsync(finalFile, { idempotent: true }).catch(() => {});
    }
  });
  try {
    // The authenticated REST response is an envelope containing a presigned URL, not a binary file.
    const result = await requestExport(controller.signal);
    assertExamOwner(owner, true);
    if (!(await Sharing.isAvailableAsync())) throw new Error("Thiết bị không hỗ trợ bảng chia sẻ file.");
    assertExamOwner(owner, true);
    if (!FileSystem.cacheDirectory) throw new Error("Không có thư mục cache để tải file.");
    temporary = `${FileSystem.cacheDirectory}sqb-exam-${Date.now()}-${Math.random().toString(36).slice(2)}.download`;
    // Never send the API Bearer token to storage. No signed URLs in logs, persistent state or cache keys.
    task = FileSystem.createDownloadResumable(result.download_url, temporary, { headers: {}, sessionType: FileSystem.FileSystemSessionType.FOREGROUND }, progress => {
      if (!cancelled) onProgress?.(progress.totalBytesExpectedToWrite > 0 ? Math.min(1, progress.totalBytesWritten / progress.totalBytesExpectedToWrite) : null);
    });
    let rejectTimeout!: (reason: Error) => void;
    const timeout = new Promise<never>((_resolve, reject) => { rejectTimeout = reject; });
    timer = setTimeout(() => { cancelled = true; void task?.cancelAsync().catch(() => {}); rejectTimeout(new Error("Tải file quá thời gian chờ. Hãy yêu cầu export lại.")); }, 120_000);
    const downloaded = await Promise.race([task.downloadAsync(), timeout]);
    if (timer) clearTimeout(timer);
    assertExamOwner(owner, true);
    if (!downloaded || cancelled) throw new Error("Tải file đã bị hủy.");
    if (downloaded.status < 200 || downloaded.status >= 300) throw new Error(`Không tải được file (HTTP ${downloaded.status}). Liên kết có thể hết hạn; hãy xuất lại.`);
    const info = await FileSystem.getInfoAsync(temporary);
    if (!info.exists || info.size <= 0) throw new Error("File tải về rỗng hoặc không tồn tại.");
    const metadata = exportFileMetadata(downloaded.headers, result.download_url, downloaded.mimeType);
    finalFile = `${temporary.slice(0, -9)}-${metadata.name}`;
    await FileSystem.moveAsync({ from: temporary, to: finalFile });
    assertExamOwner(owner, true);
    await Sharing.shareAsync(finalFile, { mimeType: metadata.mime, dialogTitle });
    assertExamOwner(owner, true);
    return { fileName: metadata.name, mimeType: metadata.mime, file_size_mb: result.file_size_mb, questions_count: result.questions_count };
  } catch (error) {
    // Native download errors can include the signed URL; never surface those messages.
    assertExamOwner(owner, true);
    if (error instanceof ApiError) throw new ApiError(error.code, "Yêu cầu export bị từ chối hoặc phản hồi không hợp lệ.", error.status);
    if (error instanceof Error && /^(Không |Tải |Thiết bị |File |Liên kết |Phản hồi |ID )/.test(error.message)) throw error;
    throw new Error("Không hoàn tất xuất/tải/chia sẻ file. Kiểm tra kết nối và quyền, rồi yêu cầu export lại.");
  } finally {
    unsubscribe(); if (timer) clearTimeout(timer); active.delete(owner);
    if (cancelled && task) await task.cancelAsync().catch(() => {});
    if (temporary) await FileSystem.deleteAsync(temporary, { idempotent: true }).catch(() => {});
    if (finalFile) await FileSystem.deleteAsync(finalFile, { idempotent: true }).catch(() => {});
  }
}
