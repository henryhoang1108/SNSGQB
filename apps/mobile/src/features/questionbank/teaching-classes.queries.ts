import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/auth.store";
import { retryCatalog, useCatalogScope } from "./queries";
import { questionBankScope } from "./selection.store";
import type { ClassListFilter, CreateClass, Enrollment } from "./teaching-classes.model";
import { activeLecturers, assignClassStudents, classRoster, createTeachingClass, teachingClass, teachingClasses } from "./teaching-classes.service";

export const teachingKeys = {
  lists: (scope: string | null) => ["course-classes", scope, "list"] as const,
  list: (scope: string | null, filter: ClassListFilter) => [...teachingKeys.lists(scope), filter] as const,
  detail: (scope: string | null, id: number) => ["course-classes", scope, "detail", id] as const,
  roster: (scope: string | null, id: number) => ["course-classes", scope, "students", id] as const,
  lecturers: (scope: string | null) => ["course-classes", scope, "lecturers"] as const,
};

function useTeachingScope() {
  const scope = useCatalogScope();
  const role = useAuthStore(s => s.user?.role);
  return role === "LECTURER" ? scope : null;
}

export function useTeachingClasses(filter: ClassListFilter, enabled = true) {
  const scope = useTeachingScope();
  return useQuery({
    queryKey: teachingKeys.list(scope, filter), enabled: !!scope && enabled, staleTime: 60_000, retry: retryCatalog,
    queryFn: ({ signal }) => teachingClasses(scope, filter, signal),
  });
}
export function useTeachingClass(id: number) {
  const scope = useTeachingScope();
  return useQuery({ queryKey: teachingKeys.detail(scope, id), enabled: !!scope, retry: retryCatalog,
    queryFn: ({ signal }) => teachingClass(scope, id, signal) });
}
export function useClassRoster(id: number, enabled: boolean) {
  const scope = useTeachingScope();
  return useQuery({ queryKey: teachingKeys.roster(scope, id), enabled: !!scope && enabled, retry: retryCatalog,
    queryFn: ({ signal }) => classRoster(scope, id, signal) });
}
export function useActiveLecturers() {
  const scope = useTeachingScope();
  return useQuery({ queryKey: teachingKeys.lecturers(scope), enabled: !!scope, retry: retryCatalog,
    queryFn: ({ signal }) => activeLecturers(scope, signal) });
}
export function useCreateTeachingClass() {
  const scope = useTeachingScope();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateClass) => createTeachingClass(scope, input), retry: false,
    onSettled: async (item, _error, input) => {
      if (!scope || scope !== questionBankScope()) return;
      if (item?.course_class_id != null) client.setQueryData(teachingKeys.detail(scope, item.course_class_id), item);
      await Promise.all([
        client.invalidateQueries({ queryKey: teachingKeys.lists(scope) }),
        client.invalidateQueries({ queryKey: ["question-bank", scope, "topics", input.subject_id, "managed"] }),
      ]);
    },
  });
}
export function useAssignClassStudents(id: number) {
  const scope = useTeachingScope();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Enrollment) => assignClassStudents(scope, id, input), retry: false,
    onSettled: async () => {
      if (!scope || scope !== questionBankScope()) return;
      await Promise.all([
        client.invalidateQueries({ queryKey: teachingKeys.roster(scope, id) }),
        client.invalidateQueries({ queryKey: teachingKeys.detail(scope, id) }),
        client.invalidateQueries({ queryKey: teachingKeys.lists(scope) }),
      ]);
    },
  });
}
