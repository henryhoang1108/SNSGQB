import { Redirect } from "expo-router";
import { useAuthStore } from "@/store/auth.store";
import { hasSession } from "@/features/auth/access-policy";
import { LoadingState } from "@/components/ui";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
export default function IndexScreen() {
  const state = useAuthStore();
  if (!state.hydrated) return <LoadingState message="Đang khôi phục đăng nhập…" />;
  return <Redirect href={hasSession(state) ? "/(tabs)" : "/(auth)/login"} />;
}
