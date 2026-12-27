import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Text, View } from "react-native";
import { AppButton, ErrorState, Feedback } from "@/components/ui";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import { errorMessage } from "@/utils/errors";
import { cancelAccountDeletion, getAccountDeletionStatus } from "./service";
import { confirmAction } from "@/utils/confirm";

export function AccountDeletionStatus({ userId }: { userId: number }) {
  const { colors } = useAppTheme();
  const client = useQueryClient();
  const version = getAuthSessionVersion();
  const currentUserId = useAuthStore(s => s.user?.userId);
  const queryKey = ["account-deletion", version, userId];
  const current = () => version === getAuthSessionVersion() && userId === useAuthStore.getState().user?.userId;
  const status = useQuery({
    queryKey, enabled: currentUserId === userId, staleTime: 0,
    queryFn: ({ signal }) => getAccountDeletionStatus(signal),
  });
  const cancel = useMutation({
    mutationFn: async () => {
      await client.cancelQueries({ queryKey, exact: true });
      if (!current()) throw new Error("Tài khoản đăng nhập đã thay đổi.");
      return cancelAccountDeletion();
    },
    onSuccess: data => { if (current()) client.setQueryData(queryKey, data); },
    onError: () => { if (current()) void client.invalidateQueries({ queryKey, exact: true }); },
  });
  if (currentUserId !== userId) return null;
  if (status.error) return <ErrorState message={errorMessage(status.error)} onRetry={() => void status.refetch()} />;
  const date = formatDateTime(status.data?.scheduled_for);
  return <View style={{ gap: 8, paddingVertical: 16 }}>
    <Text style={{ color: colors.textMuted }}>
      {status.isPending ? "Đang kiểm tra lịch xóa tài khoản…" : date ? `Tài khoản dự kiến được xóa vào ${date}.` : "Tài khoản không có lịch xóa."}
    </Text>
    {date && status.data?.can_cancel && <AppButton title="Hủy yêu cầu xóa tài khoản" variant="secondary"
      loading={cancel.isPending} disabled={status.isFetching} onPress={() => confirmAction("Hủy yêu cầu xóa tài khoản?", "Tài khoản sẽ không bị xóa theo lịch nữa.", "Hủy yêu cầu", () => cancel.mutate())} />}
    {cancel.error && <Feedback tone="error" message={errorMessage(cancel.error)} />}
  </View>;
}
