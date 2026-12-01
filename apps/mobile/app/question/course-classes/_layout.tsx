import { Stack } from "expo-router";
import { LecturerOnly } from "@/components/Access";
import { useCatalogScope } from "@/features/questionbank/queries";
import { useStackMotionOptions } from "@/navigation/motion";
import { useAppTheme } from "@/theme/useAppTheme";

export default function TeachingLayout() {
  const scope = useCatalogScope();
  const { colors } = useAppTheme();
  const motion = useStackMotionOptions();
  return <LecturerOnly><Stack key={scope} screenOptions={{ ...motion, headerStyle: { backgroundColor: colors.surface },
    headerTintColor: colors.textPrimary, headerShadowVisible: false, contentStyle: { backgroundColor: colors.background } }}>
    <Stack.Screen name="index" options={{ title: "Quản lý lớp học phần" }} />
    <Stack.Screen name="create" options={{ title: "Tạo lớp học phần" }} />
    <Stack.Screen name="[classId]" options={{ title: "Chi tiết lớp học phần" }} />
  </Stack></LecturerOnly>;
}
