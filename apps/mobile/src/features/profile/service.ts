import type { components } from "@sqb/api-types";
import { api } from "@/api/client";
import { profileSchema, updateProfileSchema } from "./model";
import type { ProfileUpdate } from "./model";

export async function getMyProfile(signal?: AbortSignal) {
  return profileSchema.parse(await api.get<components["schemas"]["ProfileResponse"]>("/users/me", undefined, { signal }));
}
export async function updateMyProfile(input: ProfileUpdate, signal?: AbortSignal) {
  const body: components["schemas"]["UpdateProfileRequest"] = updateProfileSchema.parse(input);
  return profileSchema.parse(await api.put<components["schemas"]["ProfileResponse"]>("/users/me", body, { signal }));
}
