import { randomUUID } from "expo-crypto";
import { File, FileMode } from "expo-file-system";
import { launchImageLibraryAsync } from "expo-image-picker";
import { fetch as uploadBytes } from "expo/fetch";
import { z } from "zod";
import { api, ApiError, request } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { lectureMediaSchema } from "./model";
import { assertSocialOwner } from "./service";

const positiveInteger = z.number().int().positive().safe();
const metadataSchema = z.object({
  file_name: z.string().trim().min(1).max(255),
  content_type: z.enum(["video/mp4", "video/webm"], { errorMap: () => ({ message: "Chọn video MP4 hoặc WebM." }) }),
  file_size: positiveInteger,
});
const statusSchema = z.object({
  id: z.string().uuid().optional(), part_size: positiveInteger.nullish(), uploaded_parts: z.array(positiveInteger).nullish(),
  media: lectureMediaSchema.nullish(),
});
const partUrlSchema = z.object({ upload_url: z.string().url().startsWith("https://") });

function assertLecturer(owner: string, signal?: AbortSignal) {
  assertSocialOwner(owner);
  if (useAuthStore.getState().user?.role !== "LECTURER") throw new ApiError("FORBIDDEN", "Chỉ giảng viên được tải video bài giảng.", 403);
  if (signal?.aborted) throw new Error("Đã dừng tải video.");
}

export async function pickLectureUpload(owner: string, signal: AbortSignal) {
  assertLecturer(owner, signal);
  const result = await launchImageLibraryAsync({ mediaTypes: ["videos"] });
  assertLecturer(owner, signal);
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) throw new Error("Không đọc được video đã chọn.");
  const file = asset.file ?? new File(asset.uri);
  const name = asset.fileName || file.name;
  const mime = asset.mimeType || file.type || (/\.mp4$/i.test(name) ? "video/mp4" : /\.webm$/i.test(name) ? "video/webm" : "");
  const metadata = metadataSchema.parse({ file_name: name, content_type: mime.toLowerCase(), file_size: file.size });
  return { id: randomUUID(), metadata, uri: asset.uri, webFile: asset.file };
}
export type LectureUpload = NonNullable<Awaited<ReturnType<typeof pickLectureUpload>>>;

function uploadPath(id: string) {
  return `/lecturer/medias/lecture-uploads/${z.string().uuid().parse(id)}`;
}

export async function cancelLectureUpload(owner: string, id: string) {
  assertLecturer(owner);
  await request<void>(uploadPath(id), { method: "DELETE", expectNoContent: true });
}

export async function uploadLectureVideo(owner: string, upload: LectureUpload, signal: AbortSignal, onProgress: (done: number, total: number) => void) {
  assertLecturer(owner, signal);
  const path = uploadPath(upload.id);
  // Repeating PUT with the same UUID and metadata resumes even if the first response was lost.
  const status = statusSchema.parse(await api.put(path, upload.metadata, { signal }));
  assertLecturer(owner, signal);
  if (status.id != null && status.id !== upload.id) throw new Error("Máy chủ trả về phiên tải video khác.");
  if (status.media) return status.media;
  if (!status.part_size) throw new Error("Máy chủ chưa cung cấp kích thước phần video.");
  const size = upload.metadata.file_size;
  const total = Math.ceil(size / status.part_size);
  const uploaded = new Set(status.uploaded_parts);
  if ([...uploaded].some(part => part > total)) throw new Error("Danh sách phần video đã tải không hợp lệ.");
  onProgress(uploaded.size, total);
  const handle = !upload.webFile && uploaded.size < total ? new File(upload.uri).open(FileMode.ReadOnly) : undefined;
  try {
    for (let part = 1; part <= total; part++) {
      if (uploaded.has(part)) continue;
      assertLecturer(owner, signal);
      const { upload_url } = partUrlSchema.parse(await api.post(`${path}/parts/${part}`, undefined, { signal }));
      assertLecturer(owner, signal);
      const offset = (part - 1) * status.part_size;
      const length = Math.min(status.part_size, size - offset);
      let bytes: Uint8Array<ArrayBuffer>;
      if (handle) {
        handle.offset = offset;
        bytes = await handle.readBytes(length);
      } else {
        bytes = new Uint8Array(await upload.webFile!.slice(offset, offset + length).arrayBuffer());
      }
      if (bytes.byteLength !== length) throw new Error("Kích thước video đã thay đổi. Hãy chọn lại tệp.");
      assertLecturer(owner, signal);
      const result = await uploadBytes(upload_url, { method: "PUT", body: bytes, credentials: "omit", signal });
      if (!result.ok) throw new Error(`Tải phần video thất bại (HTTP ${result.status}).`);
      assertLecturer(owner, signal);
      uploaded.add(part);
      onProgress(uploaded.size, total);
    }
  } finally {
    handle?.close();
  }
  assertLecturer(owner, signal);
  const media = await api.post(`${path}/complete`, undefined, { signal });
  assertLecturer(owner, signal);
  return lectureMediaSchema.parse(media);
}
