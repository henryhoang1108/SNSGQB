import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { assertRelationOwner } from "@/features/relationships/service";
import { useBlockState } from "@/features/relationships/block-state";
import { badgeId, badgeSchema, earnedBadgeSchema } from "./model";

async function read<T>(owner: string, path: string, schema: z.ZodType<T>, signal?: AbortSignal) {
  assertRelationOwner(owner);
  const raw = await api.get<unknown>(path, undefined, { signal });
  assertRelationOwner(owner);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi huy hiệu không hợp lệ.", 200);
  return parsed.data;
}

export function getBadges(owner: string, signal?: AbortSignal) {
  return read(owner, "/badges", z.array(badgeSchema), signal);
}

export function getBadge(owner: string, id: number, signal?: AbortSignal) {
  return read(owner, `/badges/${badgeId.parse(id)}`, badgeSchema.refine(row => row.badge_id === id), signal);
}

export function getMyBadges(owner: string, signal?: AbortSignal) {
  return read(owner, "/badges/me", z.array(earnedBadgeSchema), signal);
}

export async function getUserBadges(owner: string, id: number, signal?: AbortSignal) {
  const userId = badgeId.parse(id);
  const checkBlock = () => {
    const state = useBlockState.getState();
    if (state.owner === owner && state.blocked[userId]) {
      throw new ApiError("BLOCKED", "Bạn đã chặn tài khoản này.", 403);
    }
  };
  checkBlock();
  const rows = await read(owner, `/badges/users/${userId}`, z.array(earnedBadgeSchema), signal);
  checkBlock();
  return rows;
}
