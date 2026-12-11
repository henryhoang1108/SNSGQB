import { Stack } from "expo-router";
import { ProtectedLayout } from "@/components/Access";
import { useStackMotionOptions } from "@/navigation/motion";
import { useAppTheme } from "@/theme/useAppTheme";

export default function BadgeLayout() {
  const { colors } = useAppTheme();
  const motion = useStackMotionOptions();
  return <ProtectedLayout><Stack screenOptions={{ ...motion, headerStyle: { backgroundColor: colors.surface },
    headerTintColor: colors.textPrimary, headerShadowVisible: false }}>
    <Stack.Screen name="index" options={{ title: "Huy hiệu của tôi" }} />
    <Stack.Screen name="catalog" options={{ title: "Khám phá huy hiệu" }} />
    <Stack.Screen name="detail" options={{ title: "Chi tiết huy hiệu" }} />
  </Stack></ProtectedLayout>;
}
