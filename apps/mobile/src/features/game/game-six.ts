import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { readCatalogForScope } from "@/features/questionbank/queries";
import { predictionResponse } from "./results";

const id = z.number().int().positive().safe();
const text = z.string().nullish();
const time = z.string().datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)));
// Keep answer flags, explanations and any unknown origin fields out of UI state.
const option = z.object({ key: text, text, media_url: text });
const question = z.object({
  question_id: id, content: text, options: z.array(option).nullish(), image_urls: z.array(z.string()).nullish(),
});
const sessionSchema = z.object({
  session_id: id, week_number: z.number().int().min(1).max(53).nullish(), year: z.number().int().positive().nullish(),
  start_time: time, end_time: time, questions: z.array(question),
}).refine(session => Date.parse(session.start_time) < Date.parse(session.end_time) &&
  new Set(session.questions.map(item => item.question_id)).size === session.questions.length);
const submission = z.object({ minigame_session_id: id, selected_llm_question_ids: z.array(id) });
export type GameSixSession = z.infer<typeof sessionSchema>;
const requests = new Set<string>();

export async function getGameSixSession(owner: string, signal?: AbortSignal) {
  const raw = await readCatalogForScope(owner, () => api.get<unknown>("/games/prediction/active-session", undefined, { signal }));
  const result = sessionSchema.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Không đọc được dữ liệu lượt Game 6. Hãy tải lại.", 200);
  return result.data;
}

export function gameSixOpen(session: GameSixSession, now = Date.now()) {
  return now >= Date.parse(session.start_time) && now < Date.parse(session.end_time);
}

export async function submitGameSix(owner: string, session: GameSixSession, selected: number[]) {
  if (!gameSixOpen(session)) throw new ApiError("GAME6_CLOSED", "Lượt chơi này chưa mở hoặc đã hết thời gian nộp.", 0);
  const eligible = new Set(session.questions.map(item => item.question_id));
  if (!eligible.size || selected.some(id => !eligible.has(id)) || new Set(selected).size !== selected.length) {
    throw new Error("Danh sách câu đã chọn không khớp với lượt chơi hiện tại.");
  }
  const body = submission.parse({ minigame_session_id: session.session_id, selected_llm_question_ids: selected });
  const key = `${owner}:${session.session_id}`;
  if (requests.has(key)) throw new Error("Đang nộp dự đoán. Vui lòng chờ.");
  requests.add(key);
  try {
    const raw = await readCatalogForScope(owner, () => api.post<unknown>("/games/prediction/submit", body, { skipRefresh: true }));
    const receipt = predictionResponse.safeParse(raw);
    if (!receipt.success || receipt.data.prediction_id == null || receipt.data.game_type !== "GAME_6_LLM_IDENTIFICATION" ||
      receipt.data.target_type !== "GAME6_SESSION" || receipt.data.target_id !== session.session_id) {
      throw new ApiError("UNCERTAIN", "Chưa xác nhận được lượt nộp. Hãy kiểm tra lịch sử dự đoán.", 200);
    }
  } finally {
    requests.delete(key);
  }
}
