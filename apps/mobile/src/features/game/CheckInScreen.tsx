import { showToast } from "@/components/Toast";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, Text, View, useWindowDimensions } from "react-native";
import { router, useIsFocused, type Href } from "expo-router";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppButton, AppCard, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
import { canDisplayCachedRead } from "@/api/cache-access";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import { alreadyCheckedIn, checkInError, getCheckInStatus, submitCheckIn, type CheckInStatus } from "./check-in";

const coins = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 8 });
const shortcuts = [
  { route: "/badges", icon: "medal", label: "Huy hiệu của tôi", surface: "primarySoft", ink: "primaryDark" },
  { route: "/game/leaderboard", icon: "trophy", label: "Bảng xếp hạng", surface: "accentSoft", ink: "accent" },
  { route: "/cosmetics/shop", icon: "bag", label: "Cửa hàng", surface: "surfaceMuted", ink: "info" },
  { route: "/game/history", icon: "clock", label: "Lịch sử dự đoán", surface: "primarySoft", ink: "primaryDark" },
  { route: "/game/game-1", icon: "people", label: "Sinh viên nộp câu hỏi", surface: "primarySoft", ink: "primaryDark" },
  { route: "/game/game-2", icon: "exam", label: "Câu hỏi được duyệt", surface: "accentSoft", ink: "accent" },
  { route: "/game/game-4", icon: "book", label: "Ngân hàng đề", surface: "surfaceMuted", ink: "info" },
  { route: "/game/error-reports", icon: "warning", label: "Thợ săn lỗi", surface: "accentSoft", ink: "accent" },
  { route: "/game/game-6", icon: "sparkle", label: "Nhận diện câu hỏi AI", surface: "primarySoft", ink: "primaryDark" },
] as const satisfies readonly { route: string; icon: IconName; label: string; surface: "accentSoft" | "primarySoft" | "surfaceMuted";
  ink: "accent" | "primaryDark" | "info" }[];

/** Lecturers do not play the prediction games, check in for coins or shop: they see badges, leaderboard and error reports. */
const LECTURER_SHORTCUTS: readonly string[] = ["/badges", "/game/leaderboard", "/game/error-reports"];

export default function CheckInScreen() {
  const lecturer = useAuthStore(state => state.user?.role) === "LECTURER";
  const owner = questionBankScope();
  if (lecturer) return <ScreenContainer><GameShortcuts lecturer /></ScreenContainer>;
  return owner ? <CheckInCard key={owner} owner={owner} /> : <ScreenContainer><LoadingState /></ScreenContainer>;
}

function CheckInCard({ owner }: { owner: string }) {
  const lecturer = useAuthStore(state => state.user?.role) === "LECTURER";
  const { colors, typography } = useAppTheme();
  const cache = useQueryClient();
  const focused = useIsFocused();
  const offline = useNetworkStore(state => state.online) === false;
  const key = ["daily-check-in", owner] as const;
  const mutationKey = ["daily-check-in-write", owner] as const;
  const writing = useIsMutating({ mutationKey, exact: true }) > 0;
  const attemptedDay = useRef<string | null>(null);
  const retrying = useRef(false);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getCheckInStatus(owner, signal),
    enabled: focused && !offline,
    staleTime: 0,
    retry: false,
  });
  const mutation = useMutation({
    mutationKey,
    retry: false,
    mutationFn: async (_today: string) => {
      await cache.cancelQueries({ queryKey: key, exact: true });
      return submitCheckIn(owner);
    },
    onSuccess: receipt => {
      if (owner !== questionBankScope()) return;
      showToast(`Điểm danh thành công · +${receipt.coin_earned} xu · chuỗi ${receipt.current_streak} ngày`, "success", "flame");
      cache.setQueryData<CheckInStatus>(key, status => status?.today === receipt.check_in_date
        ? { ...status, has_checked_in_today: true, last_check_in_date: receipt.check_in_date, current_streak: receipt.current_streak }
        : status);
    },
    onSettled: () => {
      if (owner === questionBankScope()) return cache.invalidateQueries({ queryKey: key, exact: true });
    },
  });
  const status = canDisplayCachedRead(query.error) ? query.data : undefined;
  const receipt = status && mutation.data?.check_in_date === status.today ? mutation.data : undefined;
  const duplicate = status != null && mutation.variables === status.today && alreadyCheckedIn(mutation.error);
  const checkedIn = status?.has_checked_in_today || !!receipt || duplicate;
  const today = status?.today;
  const blocked = checkedIn || offline || !focused || !query.isFetchedAfterMount || query.isFetching || query.isError ||
    writing || mutation.isPending || !!mutation.error && mutation.variables === today;
  const { mutate, reset } = mutation;

  useEffect(() => {
    if (blocked || !today || attemptedDay.current === today || retrying.current || owner !== questionBankScope() ||
      cache.isMutating({ mutationKey: ["daily-check-in-write", owner], exact: true })) return;
    attemptedDay.current = today;
    mutate(today);
  }, [blocked, today, owner, mutate, cache]);

  async function retryCheckIn() {
    if (offline || query.isFetching || writing || retrying.current || owner !== questionBankScope()) return;
    retrying.current = true;
    try {
      const fresh = await query.refetch();
      if (fresh.isSuccess && owner === questionBankScope()) {
        attemptedDay.current = null;
        reset();
      }
    } finally {
      retrying.current = false;
    }
  }

  return <ScreenContainer>
    {offline && <Feedback tone="info" message="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." />}
    {!offline && query.isPending && <LoadingState message="Đang tải trạng thái điểm danh…" />}
    {query.error && <ErrorState message={checkInError(query.error)} onRetry={offline || query.isFetching ? undefined : () => void query.refetch()} />}
    {status && <AppCard>
      <View style={{ gap: 6 }}>
        <Text style={{ ...typography.caption, color: colors.textMuted }}>Chuỗi điểm danh</Text>
        <Text style={{ ...typography.heading, color: colors.primaryDark }}>{receipt?.current_streak ?? status.current_streak} ngày liên tiếp</Text>
        <Text style={{ color: colors.textPrimary }}>Hôm nay · {formatDateTime(status.today)}</Text>
        <Text style={{ color: colors.textMuted }}>Điểm danh gần nhất · {formatDateTime(status.last_check_in_date) ?? "Chưa có"}</Text>
      </View>
      {checkedIn ? <Feedback message="Đã điểm danh hôm nay." />
        : writing ? <LoadingState message="Đang điểm danh…" />
        : !mutation.error && <Feedback tone="info" message="Bạn chưa điểm danh hôm nay." />}
      {receipt && <Text style={{ color: colors.textPrimary }}>Số dư sau điểm danh · {coins.format(receipt.current_coin_balance)} Xu</Text>}
      {mutation.error && !duplicate && <ErrorState message={checkInError(mutation.error, true)}
        onRetry={offline || query.isFetching || writing || checkedIn ? undefined : () => void retryCheckIn()} />}
    </AppCard>}
    <GameShortcuts lecturer={lecturer} />
    {focused && receipt && dismissed !== receipt.check_in_date && <Modal transparent animationType="fade"
      onRequestClose={() => setDismissed(receipt.check_in_date)}>
      <View accessibilityViewIsModal style={{ flex: 1, justifyContent: "center", padding: 28, backgroundColor: colors.overlay }}>
        <AppCard style={{ width: "100%", maxWidth: 360, alignSelf: "center" }}>
          <View style={{ alignItems: "center", gap: 8 }}>
            <View style={{ width: 76, height: 76, borderRadius: 24, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" }}>
              <Icon name="medal" color={colors.accent} size={40} />
            </View>
            <Text accessibilityRole="header" style={{ ...typography.heading, color: colors.textPrimary, textAlign: "center" }}>Điểm danh thành công!</Text>
            <Text style={{ ...typography.heading, color: colors.accent, textAlign: "center" }}>+{coins.format(receipt.coin_earned)} Xu</Text>
            <Text style={{ color: colors.textMuted, textAlign: "center" }}>{receipt.current_streak} ngày liên tiếp</Text>
          </View>
          <AppButton title="Tiếp tục" icon="check" onPress={() => setDismissed(receipt.check_in_date)} />
        </AppCard>
      </View>
    </Modal>}
  </ScreenContainer>;
}

function GameShortcuts({ lecturer }: { lecturer: boolean }) {
  const { colors } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const twoColumns = width < 350 || fontScale >= 1.35;
  return <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 18 }}>
    {shortcuts.filter(item => !lecturer || LECTURER_SHORTCUTS.includes(item.route)).map(item => <Pressable key={item.route} accessibilityRole="button" accessibilityLabel={item.label}
      style={({ pressed }) => ({ width: twoColumns ? "48%" : "31%", alignItems: "center", gap: 6, paddingVertical: 6, opacity: pressed ? 0.65 : 1 })}
      onPress={() => router.push(item.route as Href)}>
      <View style={{ width: 72, height: 72, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors[item.surface] }}>
        <Icon name={item.icon} color={colors[item.ink]} size={34} />
      </View>
      <Text style={{ color: colors.textPrimary, fontSize: 13, fontWeight: "600", textAlign: "center" }}>{item.label}</Text>
    </Pressable>)}
  </View>;
}
