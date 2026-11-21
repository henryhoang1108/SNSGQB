import { sessionQuestionsSchema } from "@/features/practice/model";
export const DEMO_PRACTICE_SESSION = 8401;
export function demoPracticeSession() {
  return sessionQuestionsSchema.parse({ session_id: DEMO_PRACTICE_SESSION, session_code: "DEMO-PRACTICE", title: "[Demo] Cùng ôn tập cơ sở dữ liệu", subject_name: "Cơ sở dữ liệu", total_questions: 2,
    questions: [1, 2].map(i => ({ question_id: 84010 + i, content: i === 1 ? "Những đặc tính nào thuộc ACID?" : "Khóa chính dùng để làm gì?",
      updated_at: "2026-11-01T08:00:00Z", options: [{ key: "A", text: i === 1 ? "Tính nguyên tử" : "Định danh bản ghi" }, { key: "B", text: i === 1 ? "Tính nhất quán" : "Lưu ảnh" }, { key: "C", text: "Phương án minh họa khác" }],
      my_interaction: { answered: false, rated: false, reported: false }, source: "HOMO_SAPIENS" })) });
}
