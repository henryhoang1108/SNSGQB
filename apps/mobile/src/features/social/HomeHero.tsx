import { Confetti } from "@/components/Confetti";
import { showToast } from "@/components/Toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { Icon, type IconName } from "@/components/design";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { alreadyCheckedIn, checkInError, getCheckInStatus, submitCheckIn, type CheckInStatus } from "@/features/game/check-in";
import { useLeaderboard } from "@/features/game/results";

/** Greeting that follows the time of day. */
export function greeting(hour: number) {
  return hour < 11 ? "Chào buổi sáng" : hour < 14 ? "Chào buổi trưa" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
}

const DAY = 86_400_000;
const dayNumber = (value: string) => Date.UTC(+value.slice(0, 4), +value.slice(5, 7) - 1, +value.slice(8, 10)) / DAY;

/** The last seven days ending today, marking the days covered by the current check-in streak. */
export function weekStrip(today: string, lastCheckIn: string | null | undefined, streak: number) {
  const end = dayNumber(today);
  const last = lastCheckIn ? dayNumber(lastCheckIn) : null;
  return Array.from({ length: 7 }, (_, i) => {
    const day = end - (6 - i);
    const done = last != null && streak > 0 && day <= last && day > last - streak;
    const weekday = new Date(day * DAY).getUTCDay();
    return { done, isToday: i === 6, label: weekday === 0 ? "CN" : `T${weekday + 1}` };
  });
}

export function HomeHero() {
  const user = useAuthStore(state => state.user);
  const owner = questionBankScope();
  if (!user || !owner) return null;
  return <View style={{ gap: 14 }}>
    <GreetingCard key={owner} owner={owner} name={user.fullName} lecturer={user.role === "LECTURER"} />
    <QuickActions lecturer={user.role === "LECTURER"} />
  </View>;
}

/** Lecturers earn no coins and have no rank: their card is only the greeting. */
function GreetingCard({ owner, name, lecturer }: { owner: string; name: string; lecturer: boolean }) {
  const { colors: c } = useAppTheme();
  const cache = useQueryClient();
  const focused = useIsFocused();
  const offline = useNetworkStore(state => state.online) === false;
  // Same cache keys as the check-in screen, so both always show the same state.
  const key = ["daily-check-in", owner] as const;
  const status = useQuery({ queryKey: key, queryFn: ({ signal }) => getCheckInStatus(owner, signal), enabled: focused && !offline && !lecturer, retry: false });
  const checkIn = useMutation({
    mutationKey: ["daily-check-in-write", owner], retry: false,
    mutationFn: async () => { await cache.cancelQueries({ queryKey: key, exact: true }); return submitCheckIn(owner); },
    onSuccess: receipt => {
      if (owner !== questionBankScope()) return;
      showToast(`Điểm danh thành công · +${receipt.coin_earned} xu · chuỗi ${receipt.current_streak} ngày`, "success", "flame");
      cache.setQueryData<CheckInStatus>(key, value => value?.today === receipt.check_in_date
        ? { ...value, has_checked_in_today: true, last_check_in_date: receipt.check_in_date, current_streak: receipt.current_streak } : value);
    },
    onSettled: () => { if (owner === questionBankScope()) void cache.invalidateQueries({ queryKey: key, exact: true }); },
  });
  const board = useLeaderboard(owner, "SEMESTER", null, null, !lecturer);
  const rank = canDisplayCachedRead(board.error) ? board.data?.pages.find(page => page.my_rank != null)?.my_rank : undefined;
  const data = canDisplayCachedRead(status.error) ? status.data : undefined;
  const checkedIn = !!data?.has_checked_in_today || alreadyCheckedIn(checkIn.error);
  const streak = data?.current_streak ?? 0;
  const firstName = name.trim().split(/\s+/).pop() ?? name;
  const now = new Date();
  const dateLabel = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const days = data ? weekStrip(data.today, data.last_check_in_date, streak) : [];
  const chip = { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, height: 28, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.12)" } as const;

  return <View style={{ borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14, gap: 12, backgroundColor: c.hero, overflow: "hidden" }}>
    <View pointerEvents="none" style={{ position: "absolute", right: -40, top: -70, width: 160, height: 160, borderRadius: 80, backgroundColor: c.heroShape, opacity: 0.55 }} />
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: c.heroMuted, fontSize: 12, textTransform: "capitalize" }}>{dateLabel}</Text>
        <Text accessibilityRole="header" numberOfLines={1} style={{ color: c.onHero, fontSize: 18, lineHeight: 24, fontWeight: "700", letterSpacing: -0.3 }}>{greeting(now.getHours())}, {firstName}</Text>
      </View>
      {!lecturer && <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Chuỗi điểm danh ${streak} ngày. Mở điểm danh`} onPress={() => router.push("/game")} hitSlop={6} style={chip}>
        <Icon name="flame" size={15} color={streak > 0 ? "#F2A65A" : c.heroMuted} />
        <Text style={{ color: c.onHero, fontSize: 14, fontWeight: "700" }}>{data ? streak : "–"}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={rank?.rank != null ? `Hạng ${rank.rank} học kỳ${rank.top_percent != null ? `, top ${Number(rank.top_percent.toFixed(1))}%` : ""}. Mở bảng xếp hạng` : "Mở bảng xếp hạng"} onPress={() => router.push("/game/leaderboard")} hitSlop={6} style={chip}>
        <Icon name="trophy" size={15} color="#E9C46A" />
        <Text style={{ color: c.onHero, fontSize: 14, fontWeight: "700" }}>{rank?.rank != null ? `#${rank.rank}` : "–"}</Text>
      </Pressable>
      </>}
    </View>

    {data && !lecturer && <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View accessible accessibilityLabel={`7 ngày qua: đã điểm danh ${days.filter(d => d.done).length} ngày`} style={{ flex: 1, flexDirection: "row", justifyContent: "space-between", maxWidth: 200 }}>
        {days.map((d, i) => <View key={i} style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center",
          backgroundColor: d.done ? "#F2A65A" : "rgba(255,255,255,0.08)", borderWidth: d.isToday && !d.done ? 1.5 : 0, borderColor: c.heroMuted, borderStyle: "dashed" }}>
          {d.done ? <Icon name="check" size={12} color={c.hero} /> : <Text style={{ color: d.isToday ? c.onHero : c.heroMuted, fontSize: 9, fontWeight: d.isToday ? "700" : "500" }}>{d.label}</Text>}
        </View>)}
      </View>
      <View style={{ flex: 1 }} />
      {checkedIn ? <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
        {checkIn.data && <Confetti burstKey={checkIn.data.check_in_date} pieces={16} />}
        <Icon name="check" size={14} color="#F2A65A" />
        <Text style={{ color: c.onHero, fontSize: 13, fontWeight: "600" }}>{checkIn.data ? `+${checkIn.data.coin_earned} xu` : "Đã điểm danh"}</Text>
      </View> : <Pressable accessibilityRole="button" accessibilityLabel={streak > 0 ? `Điểm danh hôm nay để giữ chuỗi ${streak} ngày` : "Điểm danh hôm nay"} accessibilityState={{ busy: checkIn.isPending, disabled: checkIn.isPending || offline }}
        disabled={checkIn.isPending || offline} onPress={() => { if (owner === questionBankScope()) checkIn.mutate(); }}
        style={({ pressed }) => ({ height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: c.onHero, flexDirection: "row", alignItems: "center", gap: 6, opacity: offline ? 0.55 : pressed ? 0.8 : 1 })}>
        {checkIn.isPending ? <ActivityIndicator size="small" color={c.hero} /> : <Icon name="flame" size={15} color={c.hero} />}
        <Text style={{ color: c.hero, fontSize: 13, fontWeight: "700" }}>{offline ? "Cần mạng" : "Điểm danh"}</Text>
      </Pressable>}
    </View>}
    {checkIn.error && !alreadyCheckedIn(checkIn.error) && <Text style={{ color: c.onHero, fontSize: 12 }}>{checkInError(checkIn.error, true)}</Text>}
  </View>;
}

type Shortcut = { title: string; icon: IconName; route: Parameters<typeof router.push>[0]; tone: "primary" | "accent" | "info" | "warning" };
export function shortcuts(lecturer: boolean): Shortcut[] {
  const common: Shortcut[] = [
    { title: "Xếp hạng", icon: "trophy", route: "/game/leaderboard", tone: "warning" },
    { title: "Bài giảng", icon: "play", route: "/social/videos", tone: "info" },
    { title: "Huy hiệu", icon: "medal", route: "/badges", tone: "warning" },
  ];
  return lecturer
    ? [{ title: "Duyệt câu", icon: "check", route: "/question/review", tone: "primary" }, { title: "Đề thi", icon: "exam", route: "/question/exams", tone: "info" }, ...common]
    : [{ title: "Đề xuất", icon: "edit", route: "/question/classes", tone: "primary" }, { title: "Luyện tập", icon: "target", route: "/question/practice", tone: "primary" },
      ...common, { title: "Trò chơi", icon: "sparkle", route: "/game", tone: "accent" }, { title: "Cửa hàng", icon: "bag", route: "/cosmetics/shop", tone: "accent" }];
}

function QuickActions({ lecturer }: { lecturer: boolean }) {
  const { colors: c } = useAppTheme();
  const tones = { primary: [c.primarySoft, c.primaryDark], accent: [c.accentSoft, c.accent], info: [c.surfaceMuted, c.info], warning: [c.accentSoft, c.warning] } as const;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 2 }}>
    {shortcuts(lecturer).map(item => <Pressable key={item.title} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => router.push(item.route)}
      style={({ pressed }) => ({ width: 60, alignItems: "center", gap: 5, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <View style={{ width: 50, height: 50, borderRadius: 25, padding: 2, borderWidth: 1.5, borderColor: tones[item.tone][1] }}>
        <View style={{ flex: 1, borderRadius: 30, backgroundColor: tones[item.tone][0], alignItems: "center", justifyContent: "center" }}>
          <Icon name={item.icon} size={20} color={tones[item.tone][1]} />
        </View>
      </View>
      <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 11, fontWeight: "500" }}>{item.title}</Text>
    </Pressable>)}
  </ScrollView>;
}
