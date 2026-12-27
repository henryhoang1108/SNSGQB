import { Redirect, Slot } from "expo-router";
import { useAuthStore } from "@/store/auth.store";
import { hasSession } from "@/features/auth/access-policy";
import { LoadingState } from "@/components/ui";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
export default function AuthLayout() {
  const auth = useAuthStore();
  if (!auth.hydrated) return <LoadingState message="Đang khôi phục đăng nhập…" />;
  if (hasSession(auth)) return <Redirect href="/(tabs)" />;
  return <Slot />;
}
