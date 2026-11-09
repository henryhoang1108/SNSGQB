import { api, ApiError } from "@/api/client";
import { DEMO_MODE } from "@/demo";
import { courseClassesSchema, subjectsSchema } from "./model";
import { demoCourseClasses, demoSubjects } from "./demo";

export async function getSubjects(signal?: AbortSignal) {
  const data: unknown = DEMO_MODE ? demoSubjects() : await api.get<unknown>("/subjects", undefined, { signal });
  const parsed = subjectsSchema.safeParse(data);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", "Máy chủ trả danh sách môn học không hợp lệ. Vui lòng thử lại.", 200);
  return parsed.data;
}
export async function getEnrolledCourseClasses(signal?: AbortSignal) {
  const data: unknown = DEMO_MODE ? demoCourseClasses() : await api.get<unknown>("/sessions/my-enrolled-course-classes", undefined, { signal });
  const parsed = courseClassesSchema.safeParse(data);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", "Máy chủ trả danh sách lớp học phần không hợp lệ. Vui lòng thử lại.", 200);
  return parsed.data;
}
