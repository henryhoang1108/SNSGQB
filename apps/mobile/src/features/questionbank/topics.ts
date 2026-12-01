import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { requireLecturer } from "@sqb/contracts";
import { useAuthStore } from "@/store/auth.store";

const id = z.number().int().positive().safe();
const version = z.number().int().nonnegative().safe();
const topic = z.object({ id: id.optional(), name: z.string().optional(), active: z.boolean().optional() });
const managedTopic = topic.extend({ version: version.optional() });
export const topicName = z.string().trim().min(1, "Nhập tên chủ đề.").max(100, "Tên chủ đề tối đa 100 ký tự.");
const createBody = z.object({ name: topicName, active: z.boolean().optional() });
const updateBody = createBody.extend({ version });

export type Topic = z.infer<typeof topic>;
export type ManagedTopic = z.infer<typeof managedTopic>;
export type EditableTopic = Required<ManagedTopic>;
export type TopicChange =
  | ({ kind: "create" } & z.input<typeof createBody>)
  | ({ kind: "update"; id: number } & z.input<typeof updateBody>);

export function canEditTopic(item: ManagedTopic): item is EditableTopic {
  return item.id != null && item.name != null && item.active != null && item.version != null;
}

function parseResponse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", "Máy chủ trả dữ liệu chủ đề không hợp lệ.", 200);
  return parsed.data;
}

function topicPath(subjectId: number) {
  return `/subjects/${id.parse(subjectId)}/topics`;
}

export async function getSubjectTopics(subjectId: number, signal?: AbortSignal) {
  const raw = await api.get<unknown>(topicPath(subjectId), undefined, { signal });
  return parseResponse(z.array(topic), raw).filter(item => item.active !== false);
}

export async function getManagedTopics(subjectId: number, signal?: AbortSignal) {
  requireLecturer(useAuthStore.getState().user?.role);
  const raw = await api.get<unknown>("/lecturer" + topicPath(subjectId), undefined, { signal });
  return parseResponse(z.array(managedTopic), raw);
}

export async function saveTopic(subjectId: number, change: TopicChange) {
  requireLecturer(useAuthStore.getState().user?.role);
  const path = "/lecturer" + topicPath(subjectId);
  const options = { skipRefresh: true };
  const raw = change.kind === "create"
    ? await api.post<unknown>(path, createBody.parse(change), options)
    : await api.put<unknown>(`${path}/${id.parse(change.id)}`, updateBody.parse(change), options);
  return parseResponse(managedTopic, raw);
}
