import * as ImagePicker from "expo-image-picker";
import { File, Paths } from "expo-file-system";
import { mediaFileSchema } from "@sqb/contracts";
import { uploadMedia, type UploadFile, type UploadMediaProgress } from "@/api/media";
import { assertChatOwner, getMessages } from "./service";
import type { SendMessageType } from "./model";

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
  options: { canAccess?: () => boolean; onProgress?: (progress: UploadMediaProgress) => void } = {}): Promise<ChatAttachment[]> {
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
      }); current();
      if (picked.canceled) return [];
      if (!picked.assets.length || picked.assets.length > remaining) throw new Error("Số tệp được chọn vượt giới hạn.");
      for (const [index, asset] of picked.assets.entries()) {
        await append(asset.uri, asset.fileName ?? kind.toLowerCase() + "-" + (index + 1), asset.fileSize, asset.mimeType);
      }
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
