import { useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { applyProfile, getAuthSessionVersion, invalidateSession, useAuthStore } from "@/store/auth.store";
import type { Profile, ProfileUpdate } from "./model";
import { getMyProfile, updateMyProfile } from "./service";

export const profileKey = (version: number, userId: number | undefined) => ["profile", version, userId] as const;

export function useMyProfile() {
  const userId = useAuthStore(s => s.user?.userId);
  const version = getAuthSessionVersion();
  const query = useQuery({
    queryKey: profileKey(version, userId), enabled: !!userId,
    queryFn: async ({ signal }) => {
      const profile = await getMyProfile(signal);
      if (profile.user_id !== userId) throw new Error("Hồ sơ trả về không khớp tài khoản đang đăng nhập.");
      if (version === getAuthSessionVersion()) applyProfile(profile);
      return profile;
    },
  });
  useEffect(() => {
    if (query.error instanceof ApiError && query.error.status === 403 && version === getAuthSessionVersion()) {
      void invalidateSession().catch(() => {});
    }
  }, [query.error, version]);
  return query;
}
export function acceptProfile(profile: Profile, version: number) {
  if (version !== getAuthSessionVersion()) throw new Error("Tài khoản đăng nhập đã thay đổi. Vui lòng mở lại hồ sơ.");
  if (useAuthStore.getState().user?.userId !== profile.user_id) throw new Error("Hồ sơ trả về không khớp tài khoản đang đăng nhập.");
  applyProfile(profile);
  queryClient.setQueryData(profileKey(version, profile.user_id), profile);
}
export function useUpdateMyProfile() {
  const version = getAuthSessionVersion();
  return useMutation({
    mutationFn: async (input: ProfileUpdate) => {
      if (version !== getAuthSessionVersion()) throw new Error("Tài khoản đăng nhập đã thay đổi.");
      const profile = await updateMyProfile(input);
      acceptProfile(profile, version);
      return profile;
    },
  });
}
