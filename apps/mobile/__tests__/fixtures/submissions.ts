import type { SubmissionDetail } from "@/features/questionbank/submissions.model";
export function demoSubmissionDetails(): SubmissionDetail[] {
  return ["PENDING", "REVIEWING", "RESOLVED"].map((status, i) => ({
    session_id: 8101 + i, session_code: `DEMO-${i + 1}`, title: `[Demo] Ôn tập chương ${i + 1}`,
    subject_id: 101, subject_name: "Cơ sở dữ liệu", subject_code: "DEMO-IT", course_class_id: 9001,
    class_code: "DEMO-L01", semester_name: "Học kỳ minh họa", status: status as SubmissionDetail["status"],
    created_at: "2026-11-01T08:00:00Z", content: "Dữ liệu minh họa, không phải đề xuất đã gửi thật.",
    ...(i === 2 ? { reviewed_by_lecturer: "Giảng viên minh họa", reviewed_at: "2026-11-02T08:00:00Z" } : {}),
    questions: Array.from({ length: 3 }, (_, j) => ({
      question_id: 10000 + i * 3 + j, content: `Câu minh họa ${j + 1}: Khóa chính có vai trò gì?`,
      options: [{ key: "A", text: "Định danh bản ghi", is_correct: true }, { key: "B", text: "Lưu ảnh", is_correct: false }],
      source: "HOMO_SAPIENS" as const, confidence_score: 3, explanation: "Khóa chính xác định duy nhất mỗi bản ghi.",
      status: i === 2 ? "REJECTED" as const : "PENDING" as const,
      ...(i === 2 ? { rejection_code: "DUPLICATE" as const, rejection_reason: "Ví dụ phản hồi minh họa." } : {}),
    })),
  }));
}
