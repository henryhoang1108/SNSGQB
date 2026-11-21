import { Redirect } from "expo-router";
import { useAuthStore } from "@/store/auth.store";
import { LoadingState } from "@/components/ui";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
export default function IndexScreen() {
  const { user, accessToken, hydrated } = useAuthStore();
  if (!hydrated) return <LoadingState message="Đang khôi phục phiên…" />;
  return <Redirect href={user && (accessToken && !isKnownExpiredToken(accessToken)) ? "/(tabs)" : "/(auth)/login"} />;
}
