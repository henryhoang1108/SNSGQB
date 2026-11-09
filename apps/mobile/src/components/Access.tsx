import { Redirect, Slot } from "expo-router";
import { Text, View } from "react-native";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { LoadingState } from "./ui";

export function ProtectedLayout({ children }: { children?: React.ReactNode }) {
  const { user, hydrated } = useAuthStore();
  if (!hydrated) return <LoadingState message="Đang khôi phục phiên…" />;
  if (!user) return <Redirect href="/(auth)/login" />;
  return <>{children ?? <Slot />}</>;
}
export function LecturerOnly({ children }: { children: React.ReactNode }) {
  const { colors } = useAppTheme();
  const role = useAuthStore(s => s.user?.role);
  if (role !== "LECTURER") return <View style={{ padding: 24 }}><Text style={{ color: colors.textPrimary }}>Chức năng này dành cho giảng viên.</Text></View>;
  return <>{children}</>;
}
