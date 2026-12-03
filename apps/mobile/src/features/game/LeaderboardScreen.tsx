import { useState } from "react";
import { Image, Text, View } from "react-native";
import { AppButton, AppCard, Avatar, EmptyState, ErrorState, Feedback, LoadingState } from "@/components/ui";
import { SegmentedControl } from "@/components/SegmentedControl";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useCatalogScope, useSubjects } from "@/features/questionbank/queries";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { GameResultsList } from "./GameResultsList";
import { gameResultsError, uniqueRows, useLeaderboard, type LeaderboardEntry, type LeaderboardPeriod, type MyRank } from "./results";

const periods = [{ value: "SEMESTER", label: "Học kỳ" }, { value: "SUBJECT", label: "Môn học" }] as const;
const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 8 });
const showNumber = (value?: number | null) => value == null ? "—" : number.format(value);

export default function LeaderboardScreen() {
  const owner = useCatalogScope();
  return owner ? <Leaderboard key={owner} owner={owner} /> : <LoadingState />;
}

function Leaderboard({ owner }: { owner: string }) {
  const [period, setPeriod] = useState<LeaderboardPeriod>("SEMESTER");
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const offline = useNetworkStore(state => state.online) === false;
  const subjects = useSubjects(period === "SUBJECT" && !offline);
  const choices = canDisplayCachedRead(subjects.error)
    ? (subjects.data ?? []).filter(item => item.subject_id != null)
    : [];
  const subject = choices.find(item => item.subject_id === subjectId);
  const query = useLeaderboard(owner, period, subjectId);
  const pages = canDisplayCachedRead(query.error) ? query.data?.pages ?? [] : [];
  const items = uniqueRows(pages.flatMap(page => page.entries), item => item.user_id);
  const rank = pages.find(page => page.my_rank != null)?.my_rank;
  const enabled = period === "SEMESTER" || subjectId != null;

  return <GameResultsList items={items} query={query} enabled={enabled}
    emptyTitle="Chưa có người trên bảng xếp hạng"
    keyExtractor={(item, index) => String(item.user_id ?? `row-${index}`)}
    renderItem={({ item }) => <RankingRow entry={item} />}
    header={<>
      <SegmentedControl label="Phạm vi xếp hạng" value={period} options={periods}
        onChange={value => { setPeriod(value); setPicking(value === "SUBJECT" && subjectId == null); }} />
      {period === "SUBJECT" && <>
        <AppButton title={subject?.name ?? subject?.code ?? (subjectId != null ? `Môn học ${subjectId}` : "Chọn môn học")}
          icon="book" variant="secondary" onPress={() => setPicking(value => !value)} />
        {picking && <AppCard>
          {subjects.isPending && (offline ? <Feedback tone="info" message="Kết nối mạng để tải danh mục môn học." /> : <LoadingState />)}
          {subjects.error && <ErrorState message={gameResultsError(subjects.error)}
            onRetry={offline || subjects.isFetching ? undefined : () => void subjects.refetch()} />}
          {!subjects.isPending && !subjects.error && !choices.length && <EmptyState title="Chưa có môn học" />}
          {choices.map(item => <AppButton key={item.subject_id} variant="ghost" selected={subjectId === item.subject_id}
            title={[item.code, item.name].filter(Boolean).join(" · ") || `Môn học ${item.subject_id}`}
            onPress={() => { setSubjectId(item.subject_id ?? null); setPicking(false); }} />)}
        </AppCard>}
      </>}
      {rank && <YourRank rank={rank} />}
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

function RankingRow({ entry }: { entry: LeaderboardEntry }) {
  const { colors } = useAppTheme();
  return <AppCard style={{ flexDirection: "row", alignItems: "center", ...(entry.is_current_user ? { backgroundColor: colors.primarySoft, borderColor: colors.primaryDark, borderWidth: 1 } : {}) }}>
    <Text style={{ color: colors.primaryDark, fontWeight: "700" }}>{showNumber(entry.rank)}</Text>
    <View>
      <Avatar uri={entry.avatar_url} name={entry.full_name} size={42} />
      {entry.frame_url && /^https:\/\//i.test(entry.frame_url) && <Image source={{ uri: entry.frame_url }}
        accessible={false} accessibilityElementsHidden pointerEvents="none" resizeMode="contain"
        style={{ position: "absolute", width: 48, height: 48, left: -3, top: -3 }} />}
    </View>
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>{entry.full_name || "Người học"}{entry.is_current_user ? " · Bạn" : ""}</Text>
      <Text style={{ color: colors.textMuted }}>{showNumber(entry.total_points)} điểm</Text>
    </View>
  </AppCard>;
}
