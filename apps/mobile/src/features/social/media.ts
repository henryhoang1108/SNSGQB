import * as ImagePicker from "expo-image-picker";
import { uploadMedia } from "@/api/media";
import { assertSocialOwner } from "./service";
import type { Media } from "./model";
const formats: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/avif": "avif" };
export function validateSocialImage(asset: { mimeType?: string | null; fileName?: string | null; fileSize?: number | null }, size?: number) {
  if (asset.mimeType?.toLowerCase() === "image/gif" || /\.gif$/i.test(asset.fileName ?? "")) throw new Error("Không hỗ trợ GIF.");
  if ((asset.fileSize ?? 0) > 4 * 1024 * 1024 || (size != null && (!size || size > 4 * 1024 * 1024))) throw new Error("Ảnh phải có dữ liệu và không quá 4 MB.");
}
export type ImageSource = "library" | "camera";
export function pickAndUploadPostImage(owner: string, existingImages: number, signal?: AbortSignal, source: ImageSource = "library") { return pickImage(owner, "POST", existingImages, signal, source); }
export function pickAndUploadQuestionImage(owner: string, signal?: AbortSignal, source: ImageSource = "library") { return pickImage(owner, "QUESTION", 0, signal, source); }
async function pickImage(owner: string, purpose: "POST" | "QUESTION", existingImages: number, signal?: AbortSignal, source: ImageSource = "library"): Promise<Media | null> {
  assertSocialOwner(owner); if (purpose === "POST" && existingImages >= 4) throw new Error("Tối đa 4 ảnh mỗi bài.");
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync(); assertSocialOwner(owner);
    if (!permission.granted) throw new Error("Chưa được phép dùng camera. Bạn có thể chọn ảnh từ thư viện hoặc cấp quyền trong cài đặt thiết bị.");
  }
  const options = { mediaTypes: ["images"] as ("images")[], quality: 0.85, exif: false, base64: false };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  assertSocialOwner(owner); if (signal?.aborted) throw new Error("Đã hủy tải ảnh.");
  const asset = result.assets[0]; if (!asset) throw new Error("Không đọc được ảnh."); validateSocialImage(asset);
  const local = await fetch(asset.uri, { signal }); const blob = await local.blob();
  const type = (blob.type.startsWith("image/") ? blob.type : asset.mimeType ?? "").toLowerCase();
  validateSocialImage({ ...asset, mimeType: type }, blob.size);
  if (!formats[type]) throw new Error("Chọn ảnh JPEG/PNG/WebP/HEIC/HEIF/AVIF hợp lệ.");
  const data = blob.type === type ? blob : blob.slice(0, blob.size, type);
  assertSocialOwner(owner);
  const urls = await uploadMedia([{ data, content_type: type, file_name: `${purpose.toLowerCase()}.${formats[type]}`, purpose }], { existingPostImages: purpose === "POST" ? existingImages : 0, verify: true, signal });
  assertSocialOwner(owner); if (signal?.aborted || !urls[0]) throw new Error("Không xác nhận được ảnh tải lên.");
  return { url: urls[0], type: "IMAGE", width: asset.width, height: asset.height, size: data.size, name: asset.fileName ?? `post.${formats[type]}` };
}
