import { Stack } from "expo-router";
import { ProtectedLayout } from "@/components/Access";
import { useStackMotionOptions } from "@/navigation/motion";
import { useAppTheme } from "@/theme/useAppTheme";

export default function GameLayout() {
  const { colors } = useAppTheme();
  const motion = useStackMotionOptions();
  return <ProtectedLayout><Stack screenOptions={{ ...motion, headerStyle: { backgroundColor: colors.surface },
    headerTintColor: colors.textPrimary, headerShadowVisible: false }}>
    <Stack.Screen name="index" options={{ title: "Điểm danh" }} />
    <Stack.Screen name="leaderboard" options={{ title: "Bảng xếp hạng" }} />
    <Stack.Screen name="history" options={{ title: "Lịch sử dự đoán" }} />
    <Stack.Screen name="game-1" options={{ title: "Game 1 · Sinh viên nộp câu hỏi" }} />
    <Stack.Screen name="game-2" options={{ title: "Game 2 · Câu hỏi được duyệt" }} />
    <Stack.Screen name="game-4" options={{ title: "Game 4 · Ngân hàng câu hỏi" }} />
    <Stack.Screen name="game-6" options={{ title: "Game 6 · Nhận diện câu hỏi AI" }} />
  </Stack></ProtectedLayout>;
}
