import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, RefreshControl, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { canDisplayCachedRead } from "@/api/cache-access";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { retryCatalog, useCatalogScope } from "@/features/questionbank/queries";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { PracticeImage } from "@/features/practice/components";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import { gameSixOpen, getGameSixSession, submitGameSix, type GameSixSession } from "./game-six";
import { gameResultsError, predictionHistoryKey } from "./results";

const sessionKey = (owner: string) => ["game-six-session", owner] as const;
const attemptKey = (owner: string, id: number) => ["game-six-attempt", owner, id] as const;
type Attempt = "confirmed" | "rejected" | "uncertain";

export default function GameSixScreen() {
  const owner = useCatalogScope();
  return owner ? <ActiveGame key={owner} owner={owner} /> : <ScreenContainer><LoadingState /></ScreenContainer>;
}

function ActiveGame({ owner }: { owner: string }) {
  const offline = useNetworkStore(state => state.online === false);
  const focused = useIsFocused();
  const query = useQuery({
    queryKey: sessionKey(owner), enabled: focused && !offline, staleTime: 0,
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && retryCatalog(count, error),
    queryFn: ({ signal }) => getGameSixSession(owner, signal),
  });
  const unavailable = query.error instanceof ApiError && query.error.status === 404;
  const session = canDisplayCachedRead(query.error) ? query.data : undefined;
  const refresh = () => { if (!offline && !query.isFetching) void query.refetch(); };
  return <ScreenContainer refreshControl={<RefreshControl enabled={!offline} refreshing={query.isRefetching} onRefresh={refresh} />}>
    <Feedback tone="info" message="Game 6 mở vào thứ Bảy. Đọc các câu hỏi rồi chọn những câu bạn nghi do AI tạo. Bạn có thể nộp mà không chọn câu nào." />
    {offline && <Feedback tone="info" message="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." />}
    {unavailable ? <>
      <EmptyState title="Chưa có lượt Game 6 đang mở" />
      <AppButton title="Tải lại lượt chơi" variant="secondary" disabled={offline || query.isFetching} onPress={refresh} />
    </> : query.error ? <ErrorState message={gameResultsError(query.error)} onRetry={offline || query.isFetching ? undefined : refresh} /> : null}
    {!offline && query.isPending && !session && <LoadingState message="Đang tải lượt Game 6…" />}
    {session && <Round key={session.session_id} owner={owner} session={session}
      available={focused && !offline && !query.isFetching && !query.error} />}
  </ScreenContainer>;
}

function Round({ owner, session, available }: { owner: string; session: GameSixSession; available: boolean }) {
  const { colors, typography } = useAppTheme();
  const cache = useQueryClient();
  const focused = useIsFocused();
  const [now, setNow] = useState(Date.now);
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set());
  const writing = useRef(false);
  const confirming = useRef(false);
  const key = attemptKey(owner, session.session_id);
  const attempt = useQuery<Attempt>({ queryKey: key, queryFn: skipToken, gcTime: Infinity }).data;
  const end = Date.parse(session.end_time);
  const start = Date.parse(session.start_time);
  useEffect(() => {
    if (!focused || attempt || Date.now() >= end) return;
    setNow(Date.now());
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= end) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [end, focused, attempt]);

  const mutation = useMutation({
    retry: false,
    mutationFn: (ids: number[]) => submitGameSix(owner, session, ids),
    onSuccess: () => {
      if (owner !== questionBankScope()) return;
      cache.setQueryData<Attempt>(key, "confirmed");
      void cache.invalidateQueries({ queryKey: predictionHistoryKey(owner), exact: true });
    },
    onError: error => {
      if (owner !== questionBankScope() || !(error instanceof ApiError)) return;
      if (error.status === 400 || error.status === 404 || error.code === "GAME6_CLOSED") {
        cache.setQueryData<Attempt>(key, "rejected");
        void cache.invalidateQueries({ queryKey: sessionKey(owner), exact: true });
      } else if (error.code === "UNCERTAIN" || error.status >= 500 || ["NETWORK", "TIMEOUT", "CANCELLED"].includes(error.code) ||
        (error.status >= 200 && error.status < 300)) {
        cache.setQueryData<Attempt>(key, "uncertain");
        void cache.invalidateQueries({ queryKey: predictionHistoryKey(owner), exact: true });
      }
    },
  });
  const locked = !!attempt || !available || !gameSixOpen(session, now) || mutation.isPending || !session.questions.length;
  const latest = useRef(locked);
  latest.current = locked;
  const currentIds = session.questions.filter(item => selected.has(item.question_id)).map(item => item.question_id);

  function confirm() {
    if (latest.current || writing.current || confirming.current || owner !== questionBankScope() || !gameSixOpen(session)) return;
    confirming.current = true;
    Alert.alert("Nộp dự đoán Game 6?", `Bạn đã chọn ${currentIds.length}/${session.questions.length} câu. Bạn chỉ có thể nộp một lần mỗi lượt chơi.`, [
      { text: "Xem lại", style: "cancel", onPress: () => { confirming.current = false; } },
      { text: "Nộp dự đoán", onPress: () => {
        confirming.current = false;
        if (writing.current || latest.current || owner !== questionBankScope() || cache.getQueryData(key)) return;
        if (!gameSixOpen(session)) { setNow(Date.now()); return; }
        writing.current = true;
        void mutation.mutateAsync(currentIds).catch(() => {}).finally(() => { writing.current = false; });
      } },
    ]);
  }

  const seconds = Math.max(0, Math.ceil((end - now) / 1000));
  const remaining = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
  const failure = mutation.error instanceof ApiError && mutation.error.status === 404 ? "Không tìm thấy lượt Game 6."
    : attempt === "rejected" ? "Lượt chơi đã hết hạn hoặc bạn đã tham gia. Kiểm tra lịch sử dự đoán."
    : attempt === "uncertain" ? "Chưa xác nhận được lượt nộp. Hãy kiểm tra lịch sử dự đoán."
    : mutation.error ? gameResultsError(mutation.error) : null;
  return <>
    <AppCard>
      <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>
        Lượt chơi{session.week_number != null ? ` · Tuần ${session.week_number}` : ""}{session.year != null ? ` · ${session.year}` : ""}
      </Text>
      <Text style={{ color: colors.textMuted }}>Bắt đầu · {formatDateTime(session.start_time)}</Text>
      <Text style={{ color: colors.textMuted }}>Kết thúc · {formatDateTime(session.end_time)}</Text>
      {attempt === "confirmed" ? <Feedback message="Đã tham gia lượt chơi này." />
        : !attempt && <Feedback tone={now >= end ? "warning" : "info"} message={now >= end ? "Lượt chơi đã hết thời gian nộp."
          : now < start ? "Lượt chơi chưa đến giờ mở." : `Thời gian còn lại · ${remaining}`} />}
      {failure && <Feedback tone="error" message={failure} />}
      {attempt && <AppButton title="Xem lịch sử dự đoán" variant="secondary" onPress={() => router.push("/game/history")} />}
    </AppCard>
    {!session.questions.length && <EmptyState title="Lượt chơi chưa có câu hỏi" />}
    {session.questions.map((item, index) => {
      const checked = selected.has(item.question_id);
      return <AppCard key={item.question_id} style={checked ? { borderWidth: 1, borderColor: colors.primaryDark } : undefined}>
        <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>Câu {index + 1}</Text>
        {!!item.content && <Text selectable style={{ color: colors.textPrimary, lineHeight: 24 }}>{item.content}</Text>}
        {item.image_urls?.map((uri, position) => <PracticeImage key={position} uri={uri} />)}
        {item.options?.map((option, position) => <View key={position} style={{ gap: 8 }}>
          <Text selectable style={{ color: colors.textPrimary }}>{[option.key, option.text].filter(Boolean).join(". ")}</Text>
          <PracticeImage uri={option.media_url} />
        </View>)}
        <Pressable accessibilityRole="checkbox" accessibilityLabel={`Câu ${index + 1} nghi do AI tạo`}
          accessibilityState={{ checked, disabled: locked }} disabled={locked}
          style={{ minHeight: 48, justifyContent: "center", padding: 12, borderRadius: 10, backgroundColor: checked ? colors.primarySoft : colors.surfaceMuted }}
          onPress={() => setSelected(previous => {
            const next = new Set(previous);
            if (next.has(item.question_id)) next.delete(item.question_id);
            else next.add(item.question_id);
            return next;
          })}>
          <Text style={{ color: colors.textPrimary }}>{checked ? "✓ Đã chọn: nghi do AI tạo" : "Chọn: nghi do AI tạo"}</Text>
        </Pressable>
      </AppCard>;
    })}
    {!!session.questions.length && <AppCard>
      <Text accessibilityLiveRegion="polite" style={{ color: colors.textPrimary }}>Đã chọn {currentIds.length}/{session.questions.length} câu</Text>
      {!attempt && <AppButton title="Xem lại và nộp dự đoán" icon="check" disabled={locked} loading={mutation.isPending} onPress={confirm} />}
    </AppCard>}
  </>;
}
