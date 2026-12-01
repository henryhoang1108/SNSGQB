import { z } from "zod";
import { api, request } from "@/api/client";
import { assertDiscoveryOwner, parseResponse } from "@/features/discovery/service";

export const categories = z.enum(["SOCIAL", "ACADEMIC", "GAMIFICATION", "SYSTEM"]);
export const quietTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Nhập giờ theo định dạng HH:mm.");
const categorySetting = z.object({ enabled: z.boolean().optional(), description: z.string().nullish() });
const pushSettings = z.object({
  push_enabled: z.boolean().optional(),
  categories: z.record(categories, categorySetting).optional(),
  quiet_hours: z.object({ enabled: z.boolean().optional(), start_time: quietTime.optional(), end_time: quietTime.optional() }).optional(),
  sound_enabled: z.boolean().optional(),
  vibration_enabled: z.boolean().optional(),
});
export type PushSettings = z.infer<typeof pushSettings>;

export async function getPushSettings(owner: string, signal?: AbortSignal) {
  assertDiscoveryOwner(owner);
  const raw = await api.get<unknown>("/settings/push", undefined, { signal });
  assertDiscoveryOwner(owner);
  return parseResponse(pushSettings, raw);
}

export async function updatePushSettings(owner: string, changes: PushSettings) {
  assertDiscoveryOwner(owner);
  const body = pushSettings.parse(changes);
  const raw = await request<unknown>("/settings/push", { method: "PUT", body, skipRefresh: true });
  assertDiscoveryOwner(owner);
  return parseResponse(pushSettings, raw);
}
