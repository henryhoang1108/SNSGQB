import { Stack } from "expo-router";
import { ProtectedLayout } from "@/components/Access";
import { useStackMotionOptions } from "@/navigation/motion";
import { useAppTheme } from "@/theme/useAppTheme";

export default function CosmeticsLayout() {
  const { colors } = useAppTheme();
  const motion = useStackMotionOptions();
  return <ProtectedLayout><Stack screenOptions={{ ...motion, headerStyle: { backgroundColor: colors.surface },
    headerTintColor: colors.textPrimary, headerShadowVisible: false }}>
    <Stack.Screen name="shop" options={{ title: "Cửa hàng" }} />
    <Stack.Screen name="inventory" options={{ title: "Túi đồ" }} />
  </Stack></ProtectedLayout>;
}
