import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import { mediaFileSchema, CHAT_VIDEO_MAX_BYTES } from "@sqb/contracts";
import { uploadMedia, type UploadFile, type UploadMediaProgress } from "@/api/media";
import { assertChatOwner, getMessages } from "./service";
import type { SendMessageType } from "./model";
import { errorMessage } from "@/utils/errors";

export type ChatMediaKind = Exclude<SendMessageType, "TEXT">;
export type ChatAttachment = { kind: ChatMediaKind; url: string; name: string; size: number };
export const MAX_CHAT_ATTACHMENTS = 10;
let cacheSequence = 0;

function mediaType(kind: ChatMediaKind, name: string, ...types: (string | null | undefined)[]) {
  const explicit = types.map(type => type?.split(";")[0]?.trim().toLowerCase()).find(type => type && type !== "application/octet-stream");
  const extension = name.split(".").at(-1)?.toLowerCase() ?? "";
  const videoExtensions: Record<string, string> = { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", m4v: "video/x-m4v", "3gp": "video/3gpp" };
  const type = explicit ?? (kind === "GIF" && extension === "gif" ? "image/gif" : kind === "VIDEO" ? videoExtensions[extension] : undefined);
  if (kind === "GIF" && type === "image/gif") return type;
  if (kind === "VIDEO" && type?.startsWith("video/")) return type;
  if (kind === "IMAGE" && type?.startsWith("image/") && type !== "image/gif" && extension !== "gif") return type;
  throw new Error(kind === "GIF" ? "Chọn tệp đúng định dạng GIF." : kind === "VIDEO" ? "Không đọc được định dạng video đã chọn." : "Chọn ảnh tĩnh hoặc dùng mục GIF.");
}

export async function pickChatAttachments(owner: string, conversationId: number, kind: ChatMediaKind, remaining: number, signal?: AbortSignal,
  options: { canAccess?: () => boolean; onProgress?: (progress: UploadMediaProgress) => void; onNotice?: (text: string) => void } = {}): Promise<ChatAttachment[]> {
  const current = () => {
    assertChatOwner(owner);
    if (signal?.aborted || (options.canAccess && !options.canAccess())) throw new Error("Đã dừng tải tệp.");
  };
  current();
  if (!Number.isInteger(remaining) || remaining < 1 || remaining > MAX_CHAT_ATTACHMENTS) throw new Error("Tối đa 10 tệp trong một tin nhắn.");
  const history = await getMessages(owner, conversationId, undefined, signal); current();
  if (!history.conversation_type) throw new Error("Chưa xác minh được quyền truy cập hội thoại.");
  const files: UploadFile[] = [];
  let copied: File | undefined;
  const append = async (uri: string, name: string, size?: number | null, mime?: string | null) => {
    current();
    if (size != null) mediaFileSchema.parse({
      file_name: name, file_size: size, content_type: mime || (kind === "VIDEO" ? "video/*" : "image/*"), purpose: "CHAT",
    });
    const response = await fetch(uri, { signal });
    const blob = await response.blob(); current();
    const contentType = mediaType(kind, name, blob.type, mime);
    mediaFileSchema.parse({ file_name: name, file_size: blob.size, content_type: contentType, purpose: "CHAT" });
    const data = blob.type === contentType ? blob : blob.slice(0, blob.size, contentType);
    files.push({ data, content_type: contentType, file_name: name, purpose: "CHAT" });
  };
  try {
    if (kind === "GIF") {
      // Pick the original file rather than processing it through the photo picker.
      const picked = await File.pickFileAsync({ multipleFiles: false, mimeTypes: "image/gif" }); current();
      if (picked.canceled) return [];
      const file = picked.result;
      const mime = mediaType(kind, file.name, file.type);
      mediaFileSchema.parse({ file_name: file.name, file_size: file.size, content_type: mime, purpose: "CHAT" });
      copied = new File(Paths.cache, "chat-" + Date.now() + "-" + cacheSequence++ + ".gif");
      await file.copy(copied); current();
      await append(copied.uri, file.name, file.size, mime);
    } else {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: [kind === "VIDEO" ? "videos" : "images"], allowsMultipleSelection: true, selectionLimit: remaining,
        orderedSelection: true, allowsEditing: false, ...(kind === "IMAGE" ? { quality: 0.85 } : {}), exif: false, base64: false,
        // The server takes chat files up to 5 MB only, so iOS re-encodes videos at medium quality (like Messenger does);
        // a 30–40 MB clip usually comes out a few MB. Android's picker cannot re-encode, so heavy videos are still skipped there.
        ...(kind === "VIDEO" && Platform.OS === "ios" ? { videoExportPreset: ImagePicker.VideoExportPreset.MediumQuality } : {}),
      }); current();
      if (picked.canceled) return [];
      if (!picked.assets.length || picked.assets.length > remaining) throw new Error("Số tệp được chọn vượt giới hạn.");
      // Files that are too heavy are left out, and the person is told which and how heavy, instead of failing the whole batch.
      const limit = kind === "IMAGE" ? 4 * 1024 * 1024 : CHAT_VIDEO_MAX_BYTES; const noun = kind === "IMAGE" ? "ảnh" : "video";
      const max = `${Math.round(limit / 1024 / 1024)} MB`; const cap = (word: string) => word[0]!.toUpperCase() + word.slice(1);
      const heavy: number[] = []; let lateHeavy = 0;
      const done: ChatAttachment[] = []; let failure: unknown = null;
      const fits = picked.assets.filter(asset => { if (asset.fileSize != null && asset.fileSize > limit) { heavy.push(asset.fileSize); return false; } return true; });
      // One file at a time: read it, upload it with its own fresh link, then move on, so ten videos never sit in memory
      // together and a slow upload cannot outlive the links of the files after it.
      for (const [index, asset] of fits.entries()) {
        const name = asset.fileName ?? kind.toLowerCase() + "-" + (index + 1);
        try {
          files.length = 0;
          const response = await fetch(asset.uri, { signal }); const blob = await response.blob(); current();
          // Some phones do not report the size up front; the real file decides.
          if (blob.size > limit) { heavy.push(blob.size); lateHeavy++; continue; }
          const contentType = mediaType(kind, name, blob.type, asset.mimeType);
          mediaFileSchema.parse({ file_name: name, file_size: blob.size, content_type: contentType, purpose: "CHAT" });
          files.push({ data: blob.type === contentType ? blob : blob.slice(0, blob.size, contentType), content_type: contentType, file_name: name, purpose: "CHAT" });
          // Count against everything chosen ("2/4"), so the number matches what the person picked; skipped files are explained afterwards.
          options.onProgress?.({ step: "upload", completed: picked.assets.indexOf(asset), total: picked.assets.length, noun });
          const [url] = await uploadMedia([...files], { signal, verify: true }); current();
          if (!url || !/^https:\/\//i.test(url)) throw new Error("Chưa xác nhận được tệp tải lên.");
          done.push({ kind, url, name, size: blob.size });
        } catch (error) {
          current(); failure = error; break;
        }
      }
      // Plain sentences: what happened, why, and what to do next. No list of sizes.
      const tip = kind === "IMAGE" ? `Tin nhắn chỉ nhận ảnh dưới ${max}, bạn hãy chọn ảnh khác.`
        : `Tin nhắn chỉ nhận video dưới ${max}. Bạn có thể cắt ngắn video, hoặc đăng lên bài viết (video tới 100 MB).`;
      if (!done.length && !failure && heavy.length) {
        throw new Error(`${heavy.length === 1 ? (picked.assets.length === 1 ? `${cap(noun)} này` : `${cap(noun)} đã chọn`) : `Các ${noun} đã chọn`} quá nặng nên chưa gửi được. ${tip}`);
      }
      const missed = fits.length - done.length - lateHeavy;
      if (!done.length) throw failure instanceof Error ? new Error(errorMessage(failure, `Chưa tải được ${noun}. Mạng có thể chậm hoặc bị ngắt, vui lòng thử lại.`)) : new Error(`Chưa tải được ${noun}. Vui lòng thử lại.`);
      const notes = [heavy.length ? `${heavy.length} ${noun} quá nặng nên chưa gửi được. ${tip}` : null,
        failure && missed > 0 ? `${missed} ${noun} chưa tải lên được vì mạng chậm hoặc bị ngắt, bạn hãy chọn lại để thử.` : null].filter(Boolean);
      if (notes.length) options.onNotice?.(`Đã thêm ${done.length} ${noun}. ${notes.join(" ")}`);
      return done;
    }
    current();
    const urls = await uploadMedia(files, { signal, verify: true, ...(options.onProgress ? { onProgress: progress => {
      current(); options.onProgress?.(progress);
    } } : {}) }); current();
    if (urls.length !== files.length || urls.some(url => !/^https:\/\//i.test(url))) throw new Error("Chưa xác nhận đủ tệp tải lên.");
    return files.map((file, index) => ({ kind, url: urls[index]!, name: file.file_name, size: file.data.size }));
  } finally {
    if (copied) { try { if (copied.exists) await copied.delete(); } catch { /* retain the original selected file */ } }
  }
}
