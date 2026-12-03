import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { readCatalogForScope } from "@/features/questionbank/queries";
import { errorMessage } from "@/utils/errors";
import { predictionResponse } from "./results";

export type AcademicGame = "game-1" | "game-2" | "game-4";
const id = z.number().int().positive().safe();
const count = z.number().int().min(0).max(2_147_483_647);
const classes = z.array(z.object({
  course_class_id: id.nullish(), class_code: z.string().nullish(), subject_name: z.string().nullish(),
  lecturer_name: z.string().nullish(), semester: z.string().nullish(), subject_id: id.nullish(),
  already_predicted: z.boolean().nullish(), predicted_count: count.nullish(),
}));

const inputs = z.discriminatedUnion("game", [
  z.object({ game: z.literal("game-1"), course_class_id: id, predicted_count: count.min(1).max(1_000_000) }),
  z.object({ game: z.literal("game-2"), session_id: id, predicted_llm_count: count.optional(), predicted_human_count: count.optional() }),
  z.object({ game: z.literal("game-4"), subject_id: id, predicted_bank_size: count }),
]).refine(input => input.game !== "game-2" || input.predicted_llm_count !== undefined || input.predicted_human_count !== undefined,
  "Nhập ít nhất một số lượng dự đoán.");
export type PredictionInput = z.infer<typeof inputs>;

const endpoints = {
  "game-1": { path: "/games/prediction/participants", type: "GAME_1_PARTICIPANTS", target: "COURSE_CLASS" },
  "game-2": { path: "/games/prediction/approved-questions", type: "GAME_2_APPROVED_QUESTIONS", target: "SESSION" },
  "game-4": { path: "/games/prediction/bank-size", type: "GAME_4_SUBJECT_BANK_SIZE", target: "SUBJECT" },
} as const;

const requests = new Set<string>();
export const predictionClassesKey = (owner: string) => ["game-prediction-classes", owner] as const;

export async function getPredictionClasses(owner: string, signal?: AbortSignal) {
  const raw = await readCatalogForScope(owner, () => api.get<unknown>("/games/prediction/game-1/classes", undefined, { signal }));
  const parsed = classes.safeParse(raw);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", "Không đọc được danh sách lớp. Hãy tải lại.", 200);
  return parsed.data;
}

export async function sendAcademicPrediction(owner: string, input: PredictionInput) {
  const parsed = inputs.safeParse(input);
  if (!parsed.success) throw new Error("Số lượng hoặc đối tượng dự đoán không hợp lệ.");
  const { game, ...body } = parsed.data;
  const targetId = "course_class_id" in body ? body.course_class_id : "session_id" in body ? body.session_id : body.subject_id;
  const endpoint = endpoints[game];
  if (requests.has(owner)) throw new Error("Đang gửi dự đoán. Vui lòng chờ.");
  requests.add(owner);
  try {
    const raw = await readCatalogForScope(owner, () => api.post<unknown>(endpoint.path, body, { skipRefresh: true }));
    const receipt = predictionResponse.safeParse(raw);
    if (!receipt.success || receipt.data.prediction_id == null || receipt.data.game_type !== endpoint.type ||
      receipt.data.target_type !== endpoint.target || receipt.data.target_id !== targetId) {
      throw new ApiError("UNCERTAIN", "Chưa xác nhận được dự đoán. Hãy kiểm tra lịch sử trước khi gửi lại.", 200);
    }
    return receipt.data;
  } finally {
    requests.delete(owner);
  }
}

export function predictionError(error: unknown, game: AcademicGame) {
  if (error instanceof ApiError) {
    const object = game === "game-1" ? "lớp học phần" : game === "game-2" ? "phiên đề xuất" : "môn học";
    if (error.status === 401) return "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.";
    if (error.status === 403) return game === "game-1" ? "Bạn không thuộc lớp học phần này." : "Bạn chưa có quyền gửi dự đoán này.";
    if (error.status === 404) return `Không tìm thấy ${object}. Hãy tải lại và chọn lại.`;
    if (error.status === 409) return game === "game-1" ? "Đã hết hạn hoặc bạn đã dự đoán cho lớp này. Kiểm tra trạng thái lớp."
      : `Bạn đã gửi dự đoán cho ${object} này.`;
    if (error.status === 400 && game === "game-2") return "Phiên hoặc loại câu hỏi đã chọn không đủ điều kiện. Kiểm tra lại phiên và số lượng.";
    if (["NETWORK", "TIMEOUT", "UNCERTAIN"].includes(error.code) || error.status >= 500 || error.status >= 200 && error.status < 300) {
      return "Chưa xác nhận được dự đoán. Hãy kiểm tra lịch sử trước khi gửi lại.";
    }
  }
  return errorMessage(error, "Không thể gửi dự đoán. Hãy kiểm tra và thử lại.");
}
