import { Redirect } from "expo-router";
import { ActivityIndicator } from "react-native";

import { useAuthStore } from "@/store/auth.store";

export default function IndexScreen() {
  const user = useAuthStore(s => s.user);
  const hydrated = useAuthStore(s => s.hydrated);
  if (!hydrated) return <ActivityIndicator accessibilityLabel="Đang khôi phục phiên" />;
  return <Redirect href={user ? "/(tabs)" : "/(auth)/login"} />;
}
