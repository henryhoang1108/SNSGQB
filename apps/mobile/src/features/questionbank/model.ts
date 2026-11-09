import { z } from "zod";

// Verified against the live Swagger. All DTO properties are optional, not invented defaults.
const id = z.number().int().positive().safe().optional();
export const subjectSchema = z.object({ subject_id: id, code: z.string().optional(), name: z.string().optional() });
export const courseClassSchema = z.object({
  course_class_id: id, class_code: z.string().optional(),
  subject_id: id, subject_code: z.string().optional(), subject_name: z.string().optional(),
  semester_id: id, semester_name: z.string().optional(),
  active_semester: z.boolean().optional(), can_propose: z.boolean().optional(),
});
export const subjectsSchema = z.array(subjectSchema);
export const courseClassesSchema = z.array(courseClassSchema);
export type Subject = z.infer<typeof subjectSchema>;
export type CourseClass = z.infer<typeof courseClassSchema>;

export function searchText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().trim();
}
function matches(values: (string | undefined)[], search: string): boolean {
  const text = searchText(values.filter(Boolean).join(" "));
  return searchText(search).split(/\s+/).every(term => text.includes(term));
}
export function filterSubjects(items: Subject[], search: string): Subject[] {
  return items.filter(item => matches([item.name, item.code], search));
}
export function filterCourseClasses(items: CourseClass[], search: string, subjectId?: number): CourseClass[] {
  return items.filter(item => (subjectId == null || item.subject_id === subjectId)
    && matches([item.class_code, item.subject_code, item.subject_name, item.semester_name], search));
}
export function routeId(value: string | string[] | undefined): number | null {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}
