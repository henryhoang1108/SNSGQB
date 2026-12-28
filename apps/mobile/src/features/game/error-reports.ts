import { z } from "zod";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { showToast } from "@/components/Toast";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";

const str = z.string().nullish();
const num = z.number().int().safe().nullish();
const id = z.number().int().positive().safe();

export const errorReportStatus = z.enum(["PENDING", "CONFIRMED", "REJECTED"]);
export type ErrorReportStatus = z.infer<typeof errorReportStatus>;

export const errorReportStatusLabels: Record<ErrorReportStatus, string> = {
  PENDING: "Chờ xem xét",
  CONFIRMED: "Đã xác nhận",
  REJECTED: "Đã bác bỏ",
};

export const errorReportGroupSchema = z.object({
  question_id: num,
  subject_name: str,
  class_code: str,
  content: str,
  report_count: num,
  last_activity: str,
  confirmed_error: z.boolean().nullish(),
});
export type ErrorReportGroup = z.infer<typeof errorReportGroupSchema>;

export const errorReportPageGroupSchema = z.object({
  items: z.array(errorReportGroupSchema).default([]),
  has_more: z.boolean().default(false),
});

export const errorReportItemSchema = z.object({
  report_key: str,
  description: str,
  created_at: str,
  updated_at: str,
  status: errorReportStatus.nullish(),
  reviewed_at: str,
  review_note: str,
  staff_request: z.boolean().nullish(),
});
export type ErrorReportItem = z.infer<typeof errorReportItemSchema>;

export const errorReportOptionSchema = z.object({
  key: str,
  text: str,
  is_correct: z.boolean().nullish(),
  media_url: str,
  media_id: num,
});

export const errorReportDetailSchema = z.object({
  question_id: num,
  subject_name: str,
  class_code: str,
  content: str,
  image_urls: z.array(z.string()).nullish(),
  options: z.array(errorReportOptionSchema).nullish(),
  explanation: str,
  confirmed_error: z.boolean().nullish(),
  reports: z.array(errorReportItemSchema).default([]),
});
export type ErrorReportDetail = z.infer<typeof errorReportDetailSchema>;

export const errorReportSubmissionSchema = z.object({
  question_id: num,
  session_id: num,
  subject_name: str,
  content: str,
  description: str,
  submitted_at: str,
  reviewed: z.boolean().nullish(),
});
export type ErrorReportSubmission = z.infer<typeof errorReportSubmissionSchema>;

export const errorReportPageSubmissionSchema = z.object({
  items: z.array(errorReportSubmissionSchema).default([]),
  has_more: z.boolean().default(false),
});

export const errorReportCountsSchema = z.object({
  pending: z.number().int().nonnegative().default(0),
  confirmed: z.number().int().nonnegative().default(0),
  rejected: z.number().int().nonnegative().default(0),
});
export type ErrorReportCounts = z.infer<typeof errorReportCountsSchema>;

export const reviewErrorReportSchema = z.object({
  report_key: z.string().trim().min(1).max(100),
  confirmed: z.boolean(),
  notes: z.string().trim().max(500).optional(),
});
export type ReviewErrorReportInput = z.infer<typeof reviewErrorReportSchema>;

function assertOwner(owner: string) {
  if (owner !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Tài khoản đăng nhập đã thay đổi.", 0);
}

function parse<S extends z.ZodTypeAny>(schema: S, raw: unknown): z.output<S> {
  const result = schema.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi báo lỗi không hợp lệ.", 200);
  return result.data;
}

export const errorReportKeys = {
  root: (owner: string | null) => ["game-error-reports", owner] as const,
  counts: (owner: string | null) => ["game-error-reports", owner, "counts"] as const,
  groups: (owner: string | null, status: ErrorReportStatus, q: string, classId?: number) =>
    ["game-error-reports", owner, "groups", status, q, classId ?? null] as const,
  detail: (owner: string | null, questionId: number | null) => ["game-error-reports", owner, "detail", questionId] as const,
  mine: (owner: string | null) => ["game-error-reports", owner, "mine"] as const,
};

export async function getErrorReportGroups(owner: string, params: { status?: ErrorReportStatus; class_id?: number; q?: string; page?: number }, signal?: AbortSignal) {
  assertOwner(owner);
  const query: Record<string, string | number | undefined> = {
    status: params.status ?? "PENDING",
    page: params.page ?? 0,
    ...(params.class_id != null ? { class_id: id.parse(params.class_id) } : {}),
    ...(params.q?.trim() ? { q: params.q.trim().slice(0, 150) } : {}),
  };
  const raw = await api.get<unknown>("/games/error-reports", query, { signal });
  assertOwner(owner);
  return parse(errorReportPageGroupSchema, raw);
}

export async function getErrorReportCounts(owner: string, signal?: AbortSignal) {
  assertOwner(owner);
  const raw = await api.get<unknown>("/games/error-reports/counts", undefined, { signal });
  assertOwner(owner);
  return parse(errorReportCountsSchema, raw);
}

export async function getErrorReportDetail(owner: string, questionId: number, signal?: AbortSignal) {
  assertOwner(owner);
  const raw = await api.get<unknown>(`/games/error-reports/${id.parse(questionId)}`, undefined, { signal });
  assertOwner(owner);
  return parse(errorReportDetailSchema, raw);
}

export async function getMyErrorReports(owner: string, page = 0, signal?: AbortSignal) {
  assertOwner(owner);
  const raw = await api.get<unknown>("/games/error-reports/mine", { page }, { signal });
  assertOwner(owner);
  return parse(errorReportPageSubmissionSchema, raw);
}

const reviewLocks = new Set<string>();
export async function reviewErrorReport(owner: string, questionId: number, input: ReviewErrorReportInput) {
  assertOwner(owner);
  const qid = id.parse(questionId);
  const parsed = reviewErrorReportSchema.parse(input);
  const key = `${owner}:${qid}:${parsed.report_key}`;
  if (reviewLocks.has(key)) throw new Error("Đang gửi quyết định xét duyệt. Vui lòng chờ.");
  reviewLocks.add(key);
  try {
    const body = { report_key: parsed.report_key, confirmed: parsed.confirmed, ...(parsed.notes ? { notes: parsed.notes } : {}) };
    const raw = await api.post<unknown>(`/games/error-reports/${qid}/review`, body, { skipRefresh: true });
    assertOwner(owner);
    return typeof raw === "string" ? raw : "OK";
  } finally {
    reviewLocks.delete(key);
  }
}

export function useErrorReportOwner() {
  useAuthStore(s => s.user);
  useAuthStore(s => s.hydrated);
  return questionBankScope();
}

export function useErrorReportCounts(enabled = true) {
  const owner = useErrorReportOwner();
  return useQuery({
    queryKey: errorReportKeys.counts(owner),
    enabled: enabled && !!owner,
    retry: false,
    staleTime: 15_000,
    queryFn: ({ signal }) => getErrorReportCounts(owner!, signal),
  });
}

export function useErrorReportGroups(status: ErrorReportStatus, q = "", classId?: number, enabled = true) {
  const owner = useErrorReportOwner();
  return useInfiniteQuery({
    queryKey: errorReportKeys.groups(owner, status, q.trim(), classId),
    enabled: enabled && !!owner,
    retry: false,
    staleTime: 15_000,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => getErrorReportGroups(owner!, { status, q, class_id: classId, page: pageParam }, signal),
    getNextPageParam: (last, pages) => (last.has_more ? pages.length : undefined),
  });
}

export function useErrorReportDetail(questionId: number | null, enabled = true) {
  const owner = useErrorReportOwner();
  return useQuery({
    queryKey: errorReportKeys.detail(owner, questionId),
    enabled: enabled && !!owner && questionId != null,
    retry: false,
    staleTime: 0,
    queryFn: ({ signal }) => getErrorReportDetail(owner!, questionId!, signal),
  });
}

export function useMyErrorReports(enabled = true) {
  const owner = useErrorReportOwner();
  return useInfiniteQuery({
    queryKey: errorReportKeys.mine(owner),
    enabled: enabled && !!owner,
    retry: false,
    staleTime: 20_000,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => getMyErrorReports(owner!, pageParam, signal),
    getNextPageParam: (last, pages) => (last.has_more ? pages.length : undefined),
  });
}

export function useReviewErrorReport() {
  return useMutation({
    retry: false,
    mutationFn: (v: { owner: string; questionId: number; input: ReviewErrorReportInput }) =>
      reviewErrorReport(v.owner, v.questionId, v.input),
    onSuccess: (_data, v) => {
      showToast(v.input.confirmed ? "Đã xác nhận sai sót câu hỏi" : "Đã bác bỏ phiếu báo lỗi", v.input.confirmed ? "success" : "info");
      if (v.owner === questionBankScope()) {
        void queryClient.invalidateQueries({ queryKey: errorReportKeys.root(v.owner) });
      }
    },
  });
}
