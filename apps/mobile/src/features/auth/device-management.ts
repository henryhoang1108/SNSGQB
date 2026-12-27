import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { getDeviceId } from "./device";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";

const deviceSchema = z.object({
  user_device_id: z.number().int(),
  device_id: z.string().min(1),
  device_name: z.string().nullish(),
  platform: z.enum(["IOS", "ANDROID", "DESKTOP", "WEB"]),
  os_version: z.string().nullish(),
  app_version: z.string().nullish(),
  last_active_at: z.string().nullish(),
  is_active: z.boolean(),
  is_current_device: z.boolean(),
});
const devicesSchema = z.object({ devices: z.array(deviceSchema) });

export type AccountDevice = z.infer<typeof deviceSchema>;

export async function getDevices(signal?: AbortSignal) {
  const data = await api.get<unknown>("/devices", undefined, { signal });
  const parsed = devicesSchema.safeParse(data);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", "Danh sách thiết bị không hợp lệ.", 200);
  return parsed.data.devices;
}

export async function changeDevice(device: AccountDevice, action: "delete" | "logout") {
  const version = getAuthSessionVersion();
  const currentDeviceId = await getDeviceId();
  if (version !== getAuthSessionVersion() || !useAuthStore.getState().user) {
    throw new ApiError("AUTH_REQUIRED", "Tài khoản đăng nhập đã thay đổi.", 401);
  }
  if (device.is_current_device || device.device_id === currentDeviceId) {
    throw new ApiError("CURRENT_DEVICE", "Dùng Đăng xuất trên thiết bị hiện tại.", 403);
  }
  if (/[\/%\\\x00-\x1f\x7f]/.test(device.device_id) || device.device_id === "." || device.device_id === "..") {
    throw new ApiError("INVALID_DEVICE", "Mã thiết bị không hợp lệ.", 0);
  }
  const path = "/devices/" + encodeURIComponent(device.device_id);
  if (action === "logout") await api.post(path + "/logout");
  else await api.del(path);
}
