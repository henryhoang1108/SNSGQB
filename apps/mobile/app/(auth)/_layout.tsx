import { Redirect, Slot } from "expo-router";
import { useAuthStore } from "@/store/auth.store";
import { LoadingState } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
export default function AuthLayout() {
  const { user, accessToken, hydrated } = useAuthStore();
  if (!hydrated) return <LoadingState message="Đang khôi phục phiên…" />;
  if (user && (DEMO_MODE || (accessToken && !isKnownExpiredToken(accessToken)))) return <Redirect href="/(tabs)" />;
  return <Slot />;
}
