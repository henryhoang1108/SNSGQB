import { Redirect, Slot } from "expo-router";
import { LoadingState } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
export default function AuthLayout() {
  const { user, hydrated } = useAuthStore();
  if (!hydrated) return <LoadingState message="Đang khôi phục phiên…" />;
  if (user) return <Redirect href="/(tabs)" />;
  return <Slot />;
}
