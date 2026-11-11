import * as ImagePicker from "expo-image-picker";
import { File, Paths } from "expo-file-system";
import { mediaFileSchema } from "@sqb/contracts";
import { uploadMedia, type UploadFile } from "@/api/media";
import { assertChatOwner, getMessages } from "./service";

export type ChatAttachment = { kind: "IMAGE" | "FILE"; url: string; name: string; size: number };
export const MAX_CHAT_ATTACHMENTS = 10;
let cacheSequence = 0;
export async function pickChatAttachments(owner: string, conversationId: number, kind: ChatAttachment["kind"], remaining: number, signal?: AbortSignal): Promise<ChatAttachment[]> {
  const current = () => { assertChatOwner(owner); if (signal?.aborted) throw new Error("Đã dừng tải tệp."); };
  current();
  if (!Number.isInteger(remaining) || remaining < 1 || remaining > MAX_CHAT_ATTACHMENTS) throw new Error("Tối đa 10 tệp trong một tin nhắn.");
  const history = await getMessages(owner, conversationId, undefined, signal); current();
  if (!history.conversation_type) throw new Error("Chưa xác minh được quyền truy cập hội thoại.");
  const files: UploadFile[] = [];
  const copied: File[] = [];
  const append = async (uri: string, name: string, size?: number | null, mime?: string | null) => {
    current();
    if (size != null) mediaFileSchema.parse({ file_name: name, file_size: size, content_type: mime || "application/octet-stream", purpose: "CHAT" });
    const response = await fetch(uri, { signal }); const data = await response.blob(); current();
    const contentType = data.type || mime || "application/octet-stream";
    if (kind === "IMAGE" && !contentType.toLowerCase().startsWith("image/")) throw new Error("Không đọc được định dạng ảnh đã chọn.");
    mediaFileSchema.parse({ file_name: name, file_size: data.size, content_type: contentType, purpose: "CHAT" });
    files.push({ data, content_type: contentType, file_name: name, purpose: "CHAT" });
  };
  try {
    if (kind === "IMAGE") {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: remaining, orderedSelection: true,
        allowsEditing: false, quality: 0.85, exif: false, base64: false }); current();
      if (result.canceled) return [];
      if (!result.assets.length || result.assets.length > remaining) throw new Error(`Chỉ chọn tối đa ${remaining} ảnh.`);
      for (const [index, asset] of result.assets.entries()) await append(asset.uri, asset.fileName ?? `image-${index + 1}`, asset.fileSize, asset.mimeType);
    } else {
      const result = await File.pickFileAsync({ multipleFiles: false, mimeTypes: "*/*" }); current();
      if (result.canceled) return [];
      const selected = result.result;
      mediaFileSchema.parse({ file_name: selected.name, file_size: selected.size, content_type: selected.type || "application/octet-stream", purpose: "CHAT" });
      const extension = selected.name.match(/\.([a-z0-9]{1,10})$/i)?.[1] ?? "bin";
      const copy = new File(Paths.cache, `chat-${Date.now()}-${cacheSequence++}.${extension}`); copied.push(copy);
      await selected.copy(copy); current();
      await append(copy.uri, selected.name, selected.size, selected.type);
    }
    current();
    const urls = await uploadMedia(files, { signal, verify: true }); current();
    if (urls.length !== files.length || urls.some(url => !/^https:\/\//i.test(url))) throw new Error("Chưa xác nhận đủ tệp tải lên.");
    return files.map((file, index) => ({ kind, url: urls[index]!, name: file.file_name, size: file.data.size }));
  } finally {
    for (const file of copied) { try { if (file.exists) await file.delete(); } catch { /* only our cache copies; never delete the picked original */ } }
  }
}
