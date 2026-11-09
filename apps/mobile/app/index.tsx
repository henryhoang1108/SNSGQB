import { Redirect } from "expo-router";
import { LoadingState } from "@/components/ui";

import { useAuthStore } from "@/store/auth.store";

export default function IndexScreen() {
  const user = useAuthStore(s => s.user);
  const hydrated = useAuthStore(s => s.hydrated);
  if (!hydrated) return <LoadingState message="Đang khôi phục phiên…" />;
  return <Redirect href={user ? "/(tabs)" : "/(auth)/login"} />;
}
