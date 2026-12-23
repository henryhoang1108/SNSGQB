import * as ImagePicker from "expo-image-picker";
import { POST_VIDEO_MAX_BYTES } from "@sqb/contracts";
import { uploadMediaItems, type UploadFile } from "@/api/media";
import { assertSocialOwner } from "./service";
import type { Media } from "./model";
const formats: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/avif": "avif" };
export function validateSocialImage(asset: { mimeType?: string | null; fileName?: string | null; fileSize?: number | null }, size?: number) {
  if (asset.mimeType?.toLowerCase() === "image/gif" || /\.gif$/i.test(asset.fileName ?? "")) throw new Error("Không hỗ trợ GIF.");
  if ((asset.fileSize ?? 0) > 4 * 1024 * 1024 || (size != null && (!size || size > 4 * 1024 * 1024))) throw new Error("Ảnh phải có dữ liệu và không quá 4 MB.");
}
export type ImageSource = "library" | "camera";
export const MAX_POST_IMAGES = 4;
export function pickAndUploadPostImages(owner: string, existingImages: number, signal?: AbortSignal, source: ImageSource = "library") {
  return pickImages(owner, "POST", existingImages, signal, source, true);
}
export async function pickAndUploadPostImage(owner: string, existingImages: number, signal?: AbortSignal, source: ImageSource = "library") {
  return (await pickImages(owner, "POST", existingImages, signal, source))[0] ?? null;
}
export async function pickAndUploadQuestionImage(owner: string, signal?: AbortSignal, source: ImageSource = "library") {
  return (await pickImages(owner, "QUESTION", 0, signal, source))[0] ?? null;
}
export async function pickAndUploadCommentImage(owner: string, signal?: AbortSignal) {
  return (await pickImages(owner, "COMMENT", 0, signal))[0] ?? null;
}
export async function pickAndUploadGroupAvatar(owner: string, signal?: AbortSignal) {
  return (await pickImages(owner, "CHAT", 0, signal))[0] ?? null;
}
async function pickImages(owner: string, purpose: "POST" | "QUESTION" | "COMMENT" | "CHAT", existingImages: number, signal?: AbortSignal, source: ImageSource = "library", multiple = false): Promise<Media[]> {
  const assertActive = () => { assertSocialOwner(owner); if (signal?.aborted) throw new Error("Đã hủy tải ảnh."); };
  assertActive();
  if (!Number.isInteger(existingImages) || existingImages < 0) throw new Error("Số ảnh hiện có không hợp lệ.");
  const capacity = purpose === "POST" ? MAX_POST_IMAGES - existingImages : 1;
  if (capacity <= 0) throw new Error("Tối đa 4 ảnh mỗi bài.");
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync(); assertActive();
    if (!permission.granted) throw new Error("Chưa được phép dùng camera. Bạn có thể chọn ảnh từ thư viện hoặc cấp quyền trong cài đặt thiết bị.");
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.85, allowsEditing: false, exif: false, base64: false };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync({ ...options,
    allowsMultipleSelection: multiple, ...(multiple ? { selectionLimit: capacity, orderedSelection: true } : {}) });
  assertActive();
  if (result.canceled) return [];
  const assets = result.assets;
  if (!assets.length) throw new Error("Không đọc được ảnh.");
  if (assets.length > (multiple && source === "library" ? capacity : 1)) throw new Error(`Bạn chỉ có thể thêm ${capacity} ảnh nữa; tối đa 4 ảnh mỗi bài.`);
  // Check every asset before reading/uploading any of the batch.
  assets.forEach(asset => validateSocialImage(asset));
  const files: UploadFile[] = [];
  for (const [index, asset] of assets.entries()) {
    assertActive();
    const local = await fetch(asset.uri, { signal }); const blob = await local.blob(); assertActive();
    const type = (blob.type.startsWith("image/") ? blob.type : asset.mimeType ?? "").toLowerCase();
    validateSocialImage({ ...asset, mimeType: type }, blob.size);
    if (!formats[type]) throw new Error("Chọn ảnh JPEG/PNG/WebP/HEIC/HEIF/AVIF hợp lệ.");
    const data = blob.type === type ? blob : blob.slice(0, blob.size, type);
    files.push({ data, content_type: type, file_name: `${purpose.toLowerCase()}-${index + 1}.${formats[type]}`, purpose });
  }
  assertActive();
  const media = await uploadMediaItems(files, { existingPostImages: purpose === "POST" ? existingImages : 0, verify: true, signal });
  assertActive();
  if (media.length !== assets.length || media.some(item => !item.key || !/^https:\/\//i.test(item.url))) throw new Error("Không xác nhận được ảnh tải lên.");
  return assets.map((asset, index) => ({ ...media[index]!, type: "IMAGE", width: asset.width, height: asset.height,
    size: files[index]!.data.size, name: asset.fileName ?? files[index]!.file_name }));
}

const videoFormats: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
const videoByExtension: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" };
export const MAX_POST_VIDEO_MB = POST_VIDEO_MAX_BYTES / 1024 / 1024;
function videoType(name: string, ...types: (string | null | undefined)[]) {
  const explicit = types.map(type => type?.split(";")[0]?.trim().toLowerCase()).find(type => type && videoFormats[type]);
  return explicit ?? videoByExtension[name.split(".").at(-1)?.toLowerCase() ?? ""];
}
/** One video per ordinary post, uploaded through POST /medias/presign (purpose POST, ≤ 100 MiB per the API). */
export async function pickAndUploadPostVideo(owner: string, signal?: AbortSignal, onProgress?: (step: "reading" | "uploading" | "checking") => void): Promise<Media | null> {
  const assertActive = () => { assertSocialOwner(owner); if (signal?.aborted) throw new Error("Đã hủy tải video."); };
  assertActive();
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], allowsMultipleSelection: false, allowsEditing: false, exif: false, base64: false });
  assertActive();
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) throw new Error("Không đọc được video đã chọn.");
  const tooBig = `Video phải nhỏ hơn ${MAX_POST_VIDEO_MB} MB. Hãy chọn video ngắn hơn.`;
  if ((asset.fileSize ?? 0) > POST_VIDEO_MAX_BYTES) throw new Error(tooBig);
  onProgress?.("reading");
  const local = await fetch(asset.uri, { signal }); const blob = await local.blob(); assertActive();
  if (!blob.size) throw new Error("Video không có dữ liệu. Hãy chọn video khác.");
  if (blob.size > POST_VIDEO_MAX_BYTES) throw new Error(tooBig);
  const name = asset.fileName ?? "";
  const type = videoType(name, blob.type, asset.mimeType);
  if (!type) throw new Error("Chọn video MP4, MOV hoặc WebM.");
  const data = blob.type === type ? blob : blob.slice(0, blob.size, type);
  const file: UploadFile = { data, content_type: type, file_name: `post-video.${videoFormats[type]}`, purpose: "POST" };
  onProgress?.("uploading");
  const media = await uploadMediaItems([file], { verify: true, signal, onProgress: p => { if (p.step === "verify") onProgress?.("checking"); } });
  assertActive();
  const item = media[0];
  if (media.length !== 1 || !item?.key || !/^https:\/\//i.test(item.url)) throw new Error("Không xác nhận được video tải lên.");
  return { ...item, type: "VIDEO", width: asset.width ? Math.round(asset.width) : undefined, height: asset.height ? Math.round(asset.height) : undefined, size: data.size, name: name || file.file_name };
}
