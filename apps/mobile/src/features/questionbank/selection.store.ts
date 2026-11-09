import { create } from "zustand";
import { DEMO_MODE } from "@/demo";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { courseClassSchema } from "./model";
import type { CourseClass } from "./model";

export function questionBankScope(): string | null {
  const userId = useAuthStore.getState().user?.userId;
  return userId == null ? null : `${DEMO_MODE ? "demo" : "live"}:${getAuthSessionVersion()}:${userId}`;
}
interface SelectionState {
  owner: string | null; selected: CourseClass | null;
  select: (courseClass: CourseClass, owner: string) => void;
  clear: () => void;
}
export const useCourseClassSelection = create<SelectionState>(set => ({
  owner: null, selected: null,
  select: (input, owner) => {
    if (!owner || owner !== questionBankScope()) throw new Error("Phiên đăng nhập đã thay đổi. Vui lòng chọn lại lớp.");
    const item = courseClassSchema.parse(input);
    if (item.course_class_id == null) throw new Error("Lớp học phần thiếu mã định danh, chưa thể chọn.");
    set({ owner, selected: item });
  },
  clear: () => set({ owner: null, selected: null }),
}));
// One application-lifetime subscription: purge selection synchronously on logout/account switch.
useAuthStore.subscribe(() => {
  const state = useCourseClassSelection.getState();
  if (state.owner && state.owner !== questionBankScope()) state.clear();
});
