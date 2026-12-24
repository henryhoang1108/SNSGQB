import type { ReactNode } from "react";
import { router } from "expo-router";
import { AppButton, EmptyState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";

/**
 * Practice is for students. A lecturer who reaches it (search, feed, notification) gets `lecturerView`
 * when there is one (a read-only view of the set), otherwise a short explanation with the right places.
 */
export function StudentOnly({ children, lecturerView }: { children: ReactNode; lecturerView?: ReactNode }) {
  const lecturer = useAuthStore(state => state.user?.role) === "LECTURER";
  if (!lecturer) return <>{children}</>;
  if (lecturerView) return <>{lecturerView}</>;
  return <ScreenContainer>
    <EmptyState icon="target" title="Luyện tập dành cho sinh viên" description="Tài khoản giảng viên xem câu hỏi và đáp án ở màn Xét duyệt hoặc Đề thi." />
    <AppButton icon="check" title="Mở Xét duyệt" onPress={() => router.replace("/question/review")} />
    <AppButton icon="exam" title="Mở Đề thi" variant="secondary" onPress={() => router.replace("/question/exams")} />
  </ScreenContainer>;
}
