import type { ReactNode } from "react";
import { router } from "expo-router";
import { AppButton, EmptyState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";

/**
 * Games, coins and the shop are part of the students' reward system. Lecturers approve the questions
 * these games are about, so they do not play them, and they earn no coins to spend.
 */
export function StudentOnlyGame({ children, title = "Trò chơi này dành cho sinh viên", description = "Các trò chơi dự đoán và điểm thưởng là hoạt động của sinh viên." }: {
  children: ReactNode; title?: string; description?: string;
}) {
  const lecturer = useAuthStore(state => state.user?.role) === "LECTURER";
  if (!lecturer) return <>{children}</>;
  return <ScreenContainer>
    <EmptyState icon="sparkle" title={title} description={description} />
    <AppButton icon="trophy" title="Xem bảng xếp hạng" onPress={() => router.replace("/game/leaderboard")} />
  </ScreenContainer>;
}
