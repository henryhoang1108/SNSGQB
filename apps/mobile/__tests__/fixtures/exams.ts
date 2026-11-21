import { examDetailSchema, lecturerClassSchema } from "@/features/exams/model";
export function demoExam() { return examDetailSchema.parse({ exam_id: 8501, title: "[Demo] Ôn tập cơ sở dữ liệu", subject_name: "Cơ sở dữ liệu", question_count: 2, created_at: "2026-11-01T08:00:00Z",
  questions: [1, 2].map(i => ({ order: i, question_id: 85010 + i, content: `Câu minh họa ${i}: Khóa chính dùng để làm gì?`, difficulty: "UNCLASSIFIED", topic: "Mô hình quan hệ",
    options: [{ key: "A", text: "Định danh bản ghi" }, { key: "B", text: "Lưu ảnh" }] })) }); }
export function demoExamClasses() { return [lecturerClassSchema.parse({ course_class_id: 9501, class_code: "DEMO-L01", subject_id: 101, subject_name: "Cơ sở dữ liệu", active_semester: true })]; }
