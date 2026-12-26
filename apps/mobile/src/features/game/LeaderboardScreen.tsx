import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Icon } from "@/components/design";
import { SearchField } from "@/components/Chip";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { AppButton, AppCard, Avatar, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { SegmentedControl } from "@/components/SegmentedControl";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useCatalogScope, useSubjects } from "@/features/questionbank/queries";
import { useNetworkStore } from "@/store/network.store";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { GameResultsList } from "./GameResultsList";
import { gameResultsError, uniqueRows, useLeaderboard, useLeaderboardSearch, type LeaderboardEntry, type LeaderboardPeriod, type MyRank } from "./results";

const periods = [{ value: "SEMESTER", label: "Học kỳ" }, { value: "SUBJECT", label: "Môn học" }] as const;
const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 8 });
const showNumber = (value?: number | null) => value == null ? "—" : number.format(value);

export default function LeaderboardScreen() {
  const owner = useCatalogScope();
  return owner ? <Leaderboard key={owner} owner={owner} /> : <LoadingState />;
}

type Anchor = { userId: number; name: string; rank?: number | null };

function Leaderboard({ owner }: { owner: string }) {
  // The board honours students; a lecturer has no place of their own on it.
  const lecturer = useAuthStore(state => state.user?.role) === "LECTURER";
  const { colors: c } = useAppTheme();
  const [period, setPeriod] = useState<LeaderboardPeriod>("SEMESTER");
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const [input, setInput] = useState("");
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const term = useDebouncedSearch(input);
  const typed = input.trim();
  const searching = !!typed;
  const offline = useNetworkStore(state => state.online) === false;
  const subjects = useSubjects(period === "SUBJECT" && !offline);
  const choices = canDisplayCachedRead(subjects.error)
    ? (subjects.data ?? []).filter(item => item.subject_id != null)
    : [];
  const subject = choices.find(item => item.subject_id === subjectId);
  const query = useLeaderboard(owner, period, subjectId, anchor?.userId ?? null);
  const search = useLeaderboardSearch(owner, period, subjectId, searching ? term : "");
  const pages = canDisplayCachedRead(query.error) ? query.data?.pages ?? [] : [];
  const ranked = uniqueRows(pages.flatMap(page => page.entries), item => item.user_id);
  const found = uniqueRows((canDisplayCachedRead(search.error) ? search.data?.pages ?? [] : []).flatMap(page => page.entries), item => item.user_id);
  const items = searching ? found : ranked;
  const rank = pages.find(page => page.my_rank != null)?.my_rank;
  const enabled = period === "SEMESTER" || subjectId != null;
  const changeScope = (apply: () => void) => { apply(); setAnchor(null); };
  const locate = (entry: LeaderboardEntry) => {
    if (entry.user_id == null) return;
    setAnchor({ userId: entry.user_id, name: entry.full_name || "Người học", rank: entry.rank });
    setInput("");
  };

  return <GameResultsList items={items} query={searching ? search : query} enabled={enabled && (!searching || term === typed)}
    emptyTitle={searching ? `Không tìm thấy “${typed}” trên bảng xếp hạng này` : "Chưa có người trên bảng xếp hạng"}
    keyExtractor={(item, index) => String(item.user_id ?? `row-${index}`)}
    renderItem={({ item }) => <RankingRow entry={item} focused={!searching && anchor != null && item.user_id === anchor.userId}
      onLocate={searching ? () => locate(item) : undefined} />}
    header={<>
      <SegmentedControl label="Phạm vi xếp hạng" value={period} options={periods}
        onChange={value => changeScope(() => { setPeriod(value); setPicking(value === "SUBJECT" && subjectId == null); })} />
      {period === "SUBJECT" && <>
        <AppButton title={subject?.name ?? subject?.code ?? (subjectId != null ? `Môn học ${subjectId}` : "Chọn môn học")}
          icon="book" variant="secondary" onPress={() => setPicking(value => !value)} />
        {picking && <AppCard>
          {subjects.isPending && (offline ? <Feedback tone="info" message="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." /> : <LoadingState />)}
          {subjects.error && <ErrorState message={gameResultsError(subjects.error)}
            onRetry={offline || subjects.isFetching ? undefined : () => void subjects.refetch()} />}
          {!subjects.isPending && !subjects.error && !choices.length && <EmptyState title="Chưa có môn học" />}
          {choices.map(item => <AppButton key={item.subject_id} variant="ghost" selected={subjectId === item.subject_id}
            title={[item.code, item.name].filter(Boolean).join(" · ") || `Môn học ${item.subject_id}`}
            onPress={() => changeScope(() => { setSubjectId(item.subject_id ?? null); setPicking(false); })} />)}
        </AppCard>}
      </>}
      {enabled && <SearchField label="Tìm người trên bảng xếp hạng" value={input} onChangeText={setInput} placeholder="Tìm theo tên hoặc mã sinh viên" maxLength={100} />}
      {searching ? <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.3 }}>KẾT QUẢ · CHẠM ◎ ĐỂ XEM VỊ TRÍ TRÊN BẢNG</Text>
        : <>
          {rank && !anchor && !lecturer && <YourRank rank={rank} />}
          {anchor && <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: c.primarySoft }}>
            <Icon name="target" size={18} color={c.primaryDark} />
            <Text style={{ flex: 1, color: c.textPrimary, fontSize: 13 }}>{anchor.rank ? `Đang xem quanh hạng #${showNumber(anchor.rank)} · ${anchor.name}` : `Đang xem quanh vị trí của ${anchor.name}`}</Text>
            <AppButton compact title="Về đầu bảng" variant="ghost" onPress={() => setAnchor(null)} />
          </View>}
        </>}
    </>}
  />;
}

function YourRank({ rank }: { rank: MyRank }) {
  const { colors, typography } = useAppTheme();
  return <AppCard style={{ backgroundColor: colors.primarySoft }}>
    <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>Xếp hạng của bạn</Text>
    <Text style={{ color: colors.textPrimary }}>{rank.rank === 0 ? "Chưa có hạng" : `Hạng ${showNumber(rank.rank)}`} · {showNumber(rank.total_points)} điểm</Text>
    {rank.top_percent != null && rank.rank !== 0 && <Text style={{ color: colors.textMuted }}>Top {showNumber(rank.top_percent)}%</Text>}
    {rank.total_participants != null && <Text style={{ color: colors.textMuted }}>{showNumber(rank.total_participants)} người tham gia</Text>}
  </AppCard>;
}

function openProfile(entry: LeaderboardEntry) {
  if (entry.user_id == null) return;
  if (entry.is_current_user) router.push("/(tabs)/profile");
  else router.push({ pathname: "/social/user", params: { userId: String(entry.user_id) } });
}

function RankingRow({ entry, focused = false, onLocate }: { entry: LeaderboardEntry; focused?: boolean; onLocate?: () => void }) {
  const { colors } = useAppTheme();
  const podium = entry.rank === 1 ? colors.accent : entry.rank === 2 ? colors.textMuted : entry.rank === 3 ? colors.warning : null;
  const highlight = entry.is_current_user || focused;
  const name = entry.full_name || "Người học";
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 18, backgroundColor: highlight ? colors.primarySoft : colors.surface,
    borderWidth: 1, borderColor: highlight ? colors.primaryDark : colors.divider, paddingRight: onLocate ? 4 : 0 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, hạng ${showNumber(entry.rank)}, ${showNumber(entry.total_points)} điểm. Mở trang cá nhân`}
      accessibilityState={{ disabled: entry.user_id == null }} disabled={entry.user_id == null} onPress={() => openProfile(entry)}
      style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ minWidth: 36, height: 36, paddingHorizontal: 6, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: podium ?? colors.surfaceMuted }}>
        <Text style={{ color: podium ? colors.onHero : colors.primaryDark, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{showNumber(entry.rank)}</Text>
      </View>
      <Avatar uri={entry.avatar_url} frameUri={entry.frame_url} name={entry.full_name} size={42} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ color: colors.textPrimary, fontWeight: "700" }}>{entry.full_name || "Người học"}{entry.is_current_user ? " · Bạn" : ""}</Text>
        {!!entry.user_code && <Text style={{ color: colors.textMuted, fontSize: 12 }}>{entry.user_code}</Text>}
      </View>
      <Text style={{ color: colors.primaryDark, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{showNumber(entry.total_points)} điểm</Text>
    </Pressable>
    {onLocate && <AppButton compact iconOnly icon="target" title={`Xem vị trí của ${name} trên bảng`} variant="ghost" onPress={onLocate} />}
  </View>;
}
