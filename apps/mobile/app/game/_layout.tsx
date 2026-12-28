import { Stack } from "expo-router";
import { helpHeader } from "@/features/help/HelpButton";
import { ProtectedLayout } from "@/components/Access";
import { useStackMotionOptions } from "@/navigation/motion";
import { useAppTheme } from "@/theme/useAppTheme";

export default function GameLayout() {
  const { colors } = useAppTheme();
  const motion = useStackMotionOptions();
  return <ProtectedLayout><Stack screenOptions={{ ...motion, headerStyle: { backgroundColor: colors.surface },
    headerTintColor: colors.textPrimary, headerShadowVisible: false }}>
    <Stack.Screen name="index" options={{ title: "Điểm danh", ...helpHeader("games") }} />
    <Stack.Screen name="leaderboard" options={{ title: "Bảng xếp hạng", ...helpHeader("games") }} />
    <Stack.Screen name="history" options={{ title: "Lịch sử dự đoán", ...helpHeader("games") }} />
    <Stack.Screen name="game-1" options={{ title: "Game 1 · Sinh viên nộp câu hỏi", ...helpHeader("games") }} />
    <Stack.Screen name="game-2" options={{ title: "Game 2 · Câu hỏi được duyệt", ...helpHeader("games") }} />
    <Stack.Screen name="game-4" options={{ title: "Game 4 · Ngân hàng câu hỏi", ...helpHeader("games") }} />
    <Stack.Screen name="error-reports" options={{ title: "Thợ săn lỗi", ...helpHeader("games") }} />
    <Stack.Screen name="game-6" options={{ title: "Game 6 · Nhận diện câu hỏi AI", ...helpHeader("games") }} />
  </Stack></ProtectedLayout>;
}
