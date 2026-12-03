import { z } from "zod";

export const positiveId = z.number().int().positive().safe();
const text = z.string().nullish();
const num = z.number().int().safe().nullish();

export const lecturerClassSchema = z.object({
  course_class_id: positiveId.nullish(), class_code: text, subject_id: positiveId.nullish(), subject_name: text, subject_code: text,
  semester_id: num, semester_name: text, active_semester: z.boolean().nullish(), lecturer_id: num,
  lecturer_name: text, total_students: num, created_at: text,
});
export const classStudentSchema = z.object({
  user_id: positiveId.nullish(), student_code: text, full_name: text, email: text, class_name: text,
  school_faculty: text, major: text, date_of_birth: text, enrolled_at: text,
});
export const classLecturerSchema = z.object({
  id: positiveId.nullish(), full_name: text, email: text, student_lecturer_code: text, school_faculty: text,
});
export const enrollmentResultSchema = z.object({
  total_enrolled: num, already_enrolled_count: num, not_found_count: num,
  not_found_codes: z.array(z.string()).nullish(), not_found_user_ids: z.array(positiveId).nullish(),
});
export const createClassSchema = z.object({
  class_code: z.string().trim().min(1, "Nhập mã lớp học phần.").max(50, "Mã lớp tối đa 50 ký tự."),
  subject_id: positiveId, semester_id: positiveId.optional(),
}).strict();
export const enrollmentSchema = z.object({
  student_codes: z.array(z.string().trim().min(1)).optional(),
  student_user_ids: z.array(positiveId).optional(),
}).strict().refine(v => !!(v.student_codes?.length || v.student_user_ids?.length), "Nhập ít nhất một MSSV hoặc ID tài khoản.");

export type TeachingClass = z.infer<typeof lecturerClassSchema>;
export type ClassStudent = z.infer<typeof classStudentSchema>;
export type CreateClass = z.infer<typeof createClassSchema>;
export type Enrollment = z.infer<typeof enrollmentSchema>;
export type ClassListFilter = { kind: "all" } | { kind: "mine"; semesterId?: number; includeHistory?: boolean };

export function parseIdInput(value: string): number {
  const input = value.trim();
  const number = Number(input);
  if (!/^\d+$/.test(input) || !Number.isSafeInteger(number) || number <= 0) throw new Error("ID phải là số nguyên dương hợp lệ.");
  return number;
}

export function enrollmentInput(codes: string, ids: string): Enrollment {
  const tokens = (value: string) => value.trim().split(/[\s,;]+/).filter(Boolean);
  const studentCodes = [...new Set(tokens(codes))];
  const studentIds = [...new Set(tokens(ids).map(parseIdInput))];
  return enrollmentSchema.parse({
    ...(studentCodes.length > 0 && { student_codes: studentCodes }),
    ...(studentIds.length > 0 && { student_user_ids: studentIds }),
  });
}
