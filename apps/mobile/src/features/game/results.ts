import { useInfiniteQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { readCatalogForScope, retryCatalog } from "@/features/questionbank/queries";
import { useNetworkStore } from "@/store/network.store";
import { errorMessage } from "@/utils/errors";

const id = z.number().int().positive().safe();
const count = z.number().int().nonnegative().safe().nullish();
const points = z.number().finite().nullish();
const text = z.string().nullish();
const flag = z.boolean().nullish();
const pagination = z.object({ before: id.nullish(), after: id.nullish(), has_prev: flag, has_next: flag }).nullish();
const person = { full_name: text, avatar_url: text, frame_url: text, total_points: points };
const entry = z.object({ ...person, user_id: id.nullish(), user_code: text, rank: count, is_current_user: flag });
const leaderboard = z.object({
  entries: z.array(entry),
  my_rank: z.object({ ...person, rank: count, top_percent: points, total_participants: count }).nullish(),
  pagination,
});
const leaderboardSearch = z.object({ entries: z.array(entry), after: z.union([z.string(), z.number()]).nullish() });
export const predictionResponse = z.object({
  prediction_id: id.nullish(), game_type: text, target_type: text, target_id: id.nullish(),
  prediction_data: z.record(z.unknown()).nullish(), actual_data: z.record(z.unknown()).nullish(),
  status: z.enum(["PENDING", "RESOLVED"]).nullish(), is_correct: flag,
  created_at: text, target_date: text, resolved_at: text,
});
const history = z.object({ contents: z.array(predictionResponse), pagination });

export type LeaderboardEntry = z.infer<typeof entry>;
export type MyRank = NonNullable<z.infer<typeof leaderboard>["my_rank"]>;
export type Prediction = z.infer<typeof predictionResponse>;
export type LeaderboardPeriod = "SEMESTER" | "SUBJECT";
type RankingFilter = { period: "SEMESTER" } | { period: "SUBJECT"; subject_id: number };
type Cursor = { before: number; after?: never } | { after: number; before?: never };
type Page = { pagination?: z.infer<typeof pagination> };

async function readPage<T>(owner: string, schema: z.ZodType<T>, path: string,
  params: Record<string, string | number | undefined>, signal?: AbortSignal) {
  const raw = await readCatalogForScope(owner, () => api.get<unknown>(path, params, { signal }));
  const result = schema.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Không đọc được dữ liệu từ máy chủ. Hãy thử tải lại.", 200);
  return result.data;
}

export function getLeaderboard(owner: string, filter: RankingFilter, cursor?: Cursor, signal?: AbortSignal, anchorUserId?: number | null) {
  // The anchor only positions the first page; later pages follow the server cursors.
  const anchor = anchorUserId != null && !cursor ? { anchor_user_id: anchorUserId } : {};
  return readPage(owner, leaderboard, "/games/leaderboard", { ...filter, ...anchor, ...cursor, limit: 20 }, signal);
}

export function searchLeaderboard(owner: string, filter: RankingFilter, q: string, after?: string, signal?: AbortSignal) {
  return readPage(owner, leaderboardSearch, "/games/leaderboard/search", { ...filter, q, ...(after ? { after } : {}) }, signal);
}

export function getPredictionHistory(owner: string, cursor?: Cursor, signal?: AbortSignal) {
  return readPage(owner, history, "/games/my-predictions", { ...cursor, limit: 10 }, signal);
}

function useGamePages<T extends Page>(key: readonly unknown[], enabled: boolean,
  read: (cursor: Cursor | undefined, signal: AbortSignal) => Promise<T>) {
  const focused = useIsFocused();
  const offline = useNetworkStore(state => state.online) === false;
  return useInfiniteQuery({
    queryKey: key, enabled: enabled && focused && !offline,
    initialPageParam: undefined as Cursor | undefined,
    queryFn: ({ pageParam, signal }) => read(pageParam, signal),
    getNextPageParam: (last, _pages, _cursor, used) => {
      const after = last.pagination?.after;
      return last.pagination?.has_next && after != null && !used.some(cursor => cursor?.after === after) ? { after } : undefined;
    },
    getPreviousPageParam: (first, _pages, _cursor, used) => {
      const before = first.pagination?.before;
      return first.pagination?.has_prev && before != null && !used.some(cursor => cursor?.before === before) ? { before } : undefined;
    },
    retry: retryCatalog,
  });
}

export function useLeaderboard(owner: string, period: LeaderboardPeriod, subjectId: number | null, anchorUserId: number | null = null, enabled = true) {
  const selected = period === "SUBJECT" ? subjectId : null;
  return useGamePages(anchorUserId == null ? ["game-leaderboard", owner, period, selected] : ["game-leaderboard", owner, period, selected, "anchor", anchorUserId],
    enabled && (period === "SEMESTER" || selected != null),
    (cursor, signal) => getLeaderboard(owner, period === "SUBJECT" ? { period, subject_id: selected! } : { period }, cursor, signal, anchorUserId));
}

/** Finds people on the selected leaderboard by name or student code. */
export function useLeaderboardSearch(owner: string, period: LeaderboardPeriod, subjectId: number | null, term: string) {
  const focused = useIsFocused();
  const offline = useNetworkStore(state => state.online) === false;
  const selected = period === "SUBJECT" ? subjectId : null;
  return useInfiniteQuery({
    queryKey: ["game-leaderboard-search", owner, period, selected, term],
    enabled: !!term && (period === "SEMESTER" || selected != null) && focused && !offline,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => searchLeaderboard(owner, period === "SUBJECT" ? { period, subject_id: selected! } : { period }, term, pageParam, signal),
    getNextPageParam: (last, _pages, used, all) => {
      const after = last.after == null ? undefined : String(last.after);
      return after && last.entries.length > 0 && after !== used && !all.includes(after) ? after : undefined;
    },
    retry: retryCatalog,
  });
}

export function usePredictionHistory(owner: string) {
  return useGamePages(predictionHistoryKey(owner), true, (cursor, signal) => getPredictionHistory(owner, cursor, signal));
}

export const predictionHistoryKey = (owner: string) => ["game-prediction-history", owner] as const;

export function uniqueRows<T>(rows: T[], key: (row: T) => number | null | undefined) {
  const seen = new Set<number>();
  return rows.filter(row => {
    const value = key(row);
    if (value == null) return true;
    if (seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

export function gameResultsError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.";
    if (error.status === 403) return "Tài khoản hiện tại không có quyền xem dữ liệu này.";
    if (["NETWORK", "TIMEOUT"].includes(error.code) || error.status >= 500) return "Không tải được dữ liệu. Hãy kiểm tra kết nối và thử lại.";
  }
  return errorMessage(error, "Không tải được dữ liệu. Vui lòng thử lại.");
}
