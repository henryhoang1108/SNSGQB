import { Redirect, Slot } from "expo-router";
import { ActivityIndicator } from "react-native";
import { useAuthStore } from "@/store/auth.store";
export default function AuthLayout() {
  const { user, hydrated } = useAuthStore();
  if (!hydrated) return <ActivityIndicator accessibilityLabel="Đang khôi phục phiên" />;
  if (user) return <Redirect href="/(tabs)" />;
  return <Slot />;
}
