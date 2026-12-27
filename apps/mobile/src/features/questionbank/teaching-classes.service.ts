import { errorMessage } from "@/utils/errors";
import { z } from "zod";
import { api, ApiError } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "./selection.store";
import {
  classLecturerSchema, classStudentSchema, createClassSchema, enrollmentResultSchema, enrollmentSchema, lecturerClassSchema,
  positiveId, type ClassListFilter, type CreateClass, type Enrollment,
} from "./teaching-classes.model";

const root = "/lecturer/course-classes";

function assertLecturer(scope: string | null) {
  if (!scope || scope !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Tài khoản đăng nhập đã thay đổi.", 0);
  if (useAuthStore.getState().user?.role !== "LECTURER") throw new ApiError("FORBIDDEN", "Chức năng này dành cho giảng viên.", 403);
}

async function staffRequest<T>(scope: string | null, schema: z.ZodType<T>, send: () => Promise<unknown>) {
  assertLecturer(scope);
  const raw = await send();
  assertLecturer(scope);
  const result = schema.safeParse(raw);
  if (!result.success) throw new ApiError("INVALID_RESPONSE", "Phản hồi lớp học phần không hợp lệ.", 200);
  return result.data;
}

export function teachingClasses(scope: string | null, filter: ClassListFilter, signal?: AbortSignal) {
  return staffRequest(scope, z.array(lecturerClassSchema), () => {
    if (filter.kind === "all") return api.get(root, undefined, { signal });
    const params = filter.semesterId != null ? { semester_id: positiveId.parse(filter.semesterId) }
      : filter.includeHistory ? { include_history: true } : undefined;
    return api.get(root + "/my-classes", params, { signal });
  });
}

export async function teachingClass(scope: string | null, classId: number, signal?: AbortSignal) {
  const item = await staffRequest(scope, lecturerClassSchema, () => api.get(`${root}/${positiveId.parse(classId)}`, undefined, { signal }));
  if (item.course_class_id != null && item.course_class_id !== classId) {
    throw new ApiError("INVALID_RESPONSE", "Thông tin trả về không khớp với lớp đã chọn.", 200);
  }
  return item;
}

export function classRoster(scope: string | null, classId: number, signal?: AbortSignal) {
  return staffRequest(scope, z.array(classStudentSchema),
    () => api.get(`${root}/${positiveId.parse(classId)}/students`, undefined, { signal }));
}

export function activeLecturers(scope: string | null, signal?: AbortSignal) {
  return staffRequest(scope, z.array(classLecturerSchema), () => api.get(root + "/lecturers", undefined, { signal }));
}

export function createTeachingClass(scope: string | null, input: CreateClass) {
  return staffRequest(scope, lecturerClassSchema, () => api.post(root, createClassSchema.parse(input), { skipRefresh: true }));
}

export function assignClassStudents(scope: string | null, classId: number, input: Enrollment) {
  return staffRequest(scope, enrollmentResultSchema,
    () => api.post(`${root}/${positiveId.parse(classId)}/students`, enrollmentSchema.parse(input), { skipRefresh: true }));
}

export function classWriteError(error: unknown) {
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Dữ liệu không hợp lệ.";
  if (error instanceof ApiError && (["TIMEOUT", "NETWORK", "CANCELLED"].includes(error.code) || (error.status >= 200 && error.status < 300))) {
    return "Chưa xác nhận được kết quả. Hãy tải lại danh sách trước khi gửi lại.";
  }
  return errorMessage(error, "Không lưu được thay đổi.");
}
