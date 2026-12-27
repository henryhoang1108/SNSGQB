import { errorMessage } from "@/utils/errors";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { OfflineError } from "@/store/network.store";
import { getEnrolledCourseClasses, getSubjects } from "./service";
import { questionBankScope, useCourseClassSelection } from "./selection.store";

export function questionBankKey(scope: string | null, kind: "subjects" | "classes") {
  return ["question-bank", scope, kind] as const;
}
export async function readCatalogForScope<T>(scope: string | null, load: () => Promise<T>): Promise<T> {
  if (!scope || scope !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Tài khoản đăng nhập đã thay đổi.", 0);
  const data = await load();
  if (scope !== questionBankScope()) throw new ApiError("SESSION_CHANGED", "Tài khoản đăng nhập đã thay đổi.", 0);
  return data;
}
export function retryCatalog(failureCount: number, error: Error) {
  if (error instanceof OfflineError) return false;
  if (error instanceof ApiError && (error.status === 401 || error.status === 403 || error.code === "INVALID_RESPONSE" || error.code === "SESSION_CHANGED")) return false;
  return failureCount < 1;
}
export function useCatalogScope() {
  useAuthStore(s => s.user);
  useAuthStore(s => s.hydrated);
  return questionBankScope();
}
export function useSubjects(enabled = true) {
  const scope = useCatalogScope();
  return useQuery({ queryKey: questionBankKey(scope, "subjects"), enabled: enabled && scope !== null,
    staleTime: 5 * 60_000, networkMode: "always", refetchOnReconnect: true, retry: retryCatalog,
    queryFn: ({ signal }) => readCatalogForScope(scope, () => getSubjects(signal)),
  });
}
export function useEnrolledCourseClasses(enabled = true) {
  const scope = useCatalogScope();
  const query = useQuery({ queryKey: questionBankKey(scope, "classes"), enabled: enabled && scope !== null,
    staleTime: 60_000, networkMode: "always", refetchOnReconnect: true, retry: retryCatalog,
    queryFn: ({ signal }) => readCatalogForScope(scope, () => getEnrolledCourseClasses(signal)),
  });
  useEffect(() => {
    if (!scope || scope !== questionBankScope() || !query.data) return;
    const selection = useCourseClassSelection.getState();
    if (selection.owner !== scope || !selection.selected) return;
    const current = query.data.find(item => item.course_class_id === selection.selected?.course_class_id);
    if (!current) selection.clear();
    else selection.select(current, scope);
  }, [query.data, scope]);
  return query;
}
export function catalogErrorMessage(error: Error) {
  if (error instanceof ApiError && error.status === 403) return "Tài khoản hiện tại không có quyền xem danh sách này. Vui lòng kiểm tra với người cấp tài khoản.";
  if (error instanceof ApiError && error.status === 401) return "Bạn đã bị đăng xuất. Vui lòng đăng nhập lại.";
  return errorMessage(error, "Không tải được danh sách. Vui lòng thử lại.");
}
