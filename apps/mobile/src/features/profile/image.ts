import { useEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { uploadMedia } from "@/api/media";
import { getAuthSessionVersion } from "@/store/auth.store";
import { assertOnline } from "@/store/network.store";
import { acceptProfile } from "./hooks";
import { updateMyProfile } from "./service";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const formats: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
  "image/heic": "heic", "image/heif": "heif", "image/avif": "avif" };
export function validatePickedImage(asset: Pick<ImagePicker.ImagePickerAsset, "mimeType" | "fileName" | "fileSize">) {
  if (asset.mimeType?.toLowerCase() === "image/gif" || /\.gif$/i.test(asset.fileName ?? "")) throw new Error("Không hỗ trợ ảnh GIF.");
  if (asset.fileSize != null && asset.fileSize > MAX_IMAGE_BYTES) throw new Error("Ảnh vượt quá 4 MB. Vui lòng chọn ảnh nhỏ hơn.");
}
export function useProfileImage() {
  const version = getAuthSessionVersion();
  const controller = useRef<AbortController | null>(null);
  const busy = useRef(false);
  useEffect(() => () => { controller.current?.abort(); }, [version]);
  return useMutation({
    retry: false,
    mutationFn: async (purpose: "AVATAR" | "COVER") => {
      if (busy.current) throw new Error("Một ảnh đang được xử lý. Vui lòng chờ.");
      busy.current = true;
      const abort = new AbortController();
      controller.current = abort;
      const assertActive = () => {
        if (abort.signal.aborted || version !== getAuthSessionVersion()) throw new Error("Thao tác đã bị hủy do tài khoản đăng nhập thay đổi.");
      };
      try {
        assertActive();
        assertOnline();
        // System photo picker only. No broad media-library, camera or microphone permission request.
        const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true,
          aspect: purpose === "AVATAR" ? [1, 1] : [16, 7], quality: 0.85, exif: false, base64: false });
        assertActive();
        if (picked.canceled) return null;
        const asset = picked.assets[0];
        if (!asset) throw new Error("Không đọc được ảnh đã chọn.");
        validatePickedImage(asset);
        let blob: Blob;
        try {
          const local = await fetch(asset.uri, { signal: abort.signal });
          blob = await local.blob();
        } catch { throw new Error("Không đọc được ảnh trên thiết bị. Vui lòng chọn lại ảnh."); }
        assertActive();
        const contentType = (blob.type.startsWith("image/") ? blob.type : asset.mimeType ?? "").toLowerCase();
        const extension = formats[contentType];
        if (!extension) throw new Error("Chọn ảnh JPEG, PNG, WebP, HEIC, HEIF hoặc AVIF hợp lệ.");
        if (!blob.size || blob.size > MAX_IMAGE_BYTES) throw new Error("Ảnh phải có dữ liệu và không vượt quá 4 MB.");
        const data = blob.type === contentType ? blob : blob.slice(0, blob.size, contentType);
        const urls = await uploadMedia([{ data, content_type: contentType, file_name: `${purpose.toLowerCase()}.${extension}`, purpose }], { signal: abort.signal, verify: true });
        const url = urls[0];
        assertActive();
        if (!url) throw new Error("Không nhận được đường dẫn ảnh đã tải lên. Vui lòng thử lại.");
        const profile = await updateMyProfile(purpose === "AVATAR" ? { avatar_url: url } : { cover_url: url }, abort.signal);
        assertActive();
        acceptProfile(profile, version);
        return profile;
      } catch (error) {
        if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" && /permission/i.test(error.code)) {
          throw new Error("Thiết bị chưa cho phép chọn ảnh. Kiểm tra quyền ảnh trong Cài đặt rồi thử lại.");
        }
        throw error;
      } finally {
        busy.current = false;
        if (controller.current === abort) controller.current = null;
      }
    },
  });
}
