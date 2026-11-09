import { z } from "zod";
import { presignSchema } from "@sqb/contracts";
import type { components } from "@sqb/api-types";
import { api } from "@/api/client";
import { assertOnline } from "@/store/network.store";

export type UploadFile = Omit<components["schemas"]["PresignFileItem"], "file_size"> & { data: Blob };
const httpsUrl = z.string().url().refine(value => value.startsWith("https://"), "URL tải lên phải dùng HTTPS.");
const responseSchema = z.object({ presigned_urls: z.array(z.object({
  object_key: z.string().min(1), upload_url: httpsUrl, public_url: httpsUrl,
  expires_in_seconds: z.number().positive(),
})) });

/** Validate the entire batch before presigning. Returns URLs only after every PUT succeeds. */
export async function uploadMedia(files: UploadFile[], options: { signal?: AbortSignal; existingPostImages?: number; verify?: boolean } = {}): Promise<string[]> {
  const body = presignSchema.parse({ files: files.map(({ data, ...metadata }) => ({ ...metadata, file_size: data.size })) });
  const existing = z.number().int().min(0).max(4).parse(options.existingPostImages ?? 0);
  if (existing + body.files.filter(f => f.purpose === "POST").length > 4) throw new Error("Mỗi bài viết chỉ được đính kèm tối đa 4 ảnh.");
  files.forEach(file => {
    if (file.data.type && file.data.type.toLowerCase() !== file.content_type.toLowerCase()) throw new Error("Loại tệp không khớp với nội dung tải lên.");
  });
  assertOnline();
  const response = responseSchema.parse(await api.post<components["schemas"]["PresignMediaResponse"]>("/medias/presign", body, { signal: options.signal }));
  if (response.presigned_urls.length !== files.length) throw new Error("Số URL tải lên không khớp số tệp.");
  const requestedAt = Date.now();
  for (const [index, file] of files.entries()) {
    const signed = response.presigned_urls[index]!;
    assertOnline();
    if (Date.now() >= requestedAt + signed.expires_in_seconds * 1000) throw new Error("URL tải lên đã hết hạn. Vui lòng thử lại.");
    const controller = new AbortController();
    const abort = () => controller.abort();
    options.signal?.addEventListener("abort", abort);
    if (options.signal?.aborted) controller.abort();
    const timeout = setTimeout(abort, 120_000);
    try {
      // R2 expects binary bytes, with no API bearer token or envelope.
      const result = await fetch(signed.upload_url, { method: "PUT", body: file.data,
        headers: { "Content-Type": file.content_type }, signal: controller.signal });
      if (!result.ok) throw new Error(`Tải tệp thất bại (HTTP ${result.status}).`);
    } finally { clearTimeout(timeout); options.signal?.removeEventListener("abort", abort); }
  }
  const urls = response.presigned_urls.map(item => item.public_url);
  if (options.verify) {
    const verified = z.object({ missing_urls: z.array(z.string()) }).parse(
      await api.post<components["schemas"]["MediaVerifyResponse"]>("/medias/verify", { urls }, { signal: options.signal }));
    if (verified.missing_urls.length) throw new Error("Máy chủ chưa tìm thấy ảnh vừa tải lên. Vui lòng thử lại.");
  }
  return urls;
}
