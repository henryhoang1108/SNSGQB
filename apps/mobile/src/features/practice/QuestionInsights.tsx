import { canDisplayCachedRead } from "@/api/cache-access";
import { Text } from "react-native";
import { AppButton, AppCard, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import { Metrics } from "./components";
import { useQuestionRatings, useQuestionStatistics } from "./queries";
import { practiceError } from "./service";
export default function QuestionInsights({ questionId }: { questionId: number | null }) {
  const { colors: c, typography } = useAppTheme();
  const stats = useQuestionStatistics(questionId);
  const ratings = useQuestionRatings(questionId);
  const s = stats.data;
  const ratingsVisible = canDisplayCachedRead(ratings.error);
  const entries = ratingsVisible ? ratings.data?.pages.flatMap(p => p.items ?? []) ?? [] : [];
  const seen = new Set<number>();
  const unique = entries.filter(row => {
    if (row.user_id == null) return true;
    if (seen.has(row.user_id)) return false;
    seen.add(row.user_id);
    return true;
  });
  const scores = s?.rating_summary?.distribution;
  const stars = scores && Object.fromEntries(Object.entries(scores).map(([score, count]) => [`${Number(score) + 1} sao`, count]));
  if (questionId == null) return <EmptyState title="Thiếu ID câu hỏi để xem thống kê và đánh giá" />;
  return <>
    <Text style={{ ...typography.subheading, color: c.textPrimary }}>Thống kê câu hỏi</Text>
    {stats.error && <ErrorState message={practiceError(stats.error)} onRetry={() => void stats.refetch()} />}
    {stats.isPending ? <LoadingState /> : (!stats.error || (stats.data && canDisplayCachedRead(stats.error))) && <AppCard>
      {s?.total_answer != null && <Text style={{ color: c.textPrimary }}>Lượt trả lời: {s.total_answer}</Text>}
      {s?.correct_rate != null && <Text style={{ color: c.textPrimary }}>Tỷ lệ đúng: {Number((s.correct_rate * 100).toFixed(1))}%</Text>}
      <Metrics title="Phân bố phương án" values={s?.option_distribution} />
      {s?.rating_summary?.avg_rating != null && <Text style={{ color: c.textPrimary }}>Đánh giá trung bình: {Number((s.rating_summary.avg_rating + 1).toFixed(2))}/5 sao</Text>}
      {s?.rating_summary?.total_ratings != null && <Text style={{ color: c.textPrimary }}>Lượt đánh giá: {s.rating_summary.total_ratings}</Text>}
      <Metrics title="Số lượt theo mức sao" values={stars} />
      {(!s || !Object.values(s).some(v => v != null)) && <EmptyState title="Chưa có số liệu thống kê" />}
    </AppCard>}
    <Text style={{ ...typography.subheading, color: c.textPrimary }}>Đánh giá của người học</Text>
    {ratings.isPending && <LoadingState />}
    {ratings.error && <ErrorState message={practiceError(ratings.error)} onRetry={() => { void (ratings.isFetchNextPageError ? ratings.fetchNextPage() : ratings.refetch()); }} />}
    {unique.map((row, i) => <AppCard key={row.user_id ?? `rating-${i}`}>
      <Text style={{ color: c.textPrimary }}>{row.reviewer_name ?? "Người học"}</Text>
      {row.rating != null && <Text style={{ color: c.primaryDark }}>{row.rating + 1}/5 sao</Text>}
      {row.comment != null && <Text style={{ color: c.textPrimary, lineHeight: 24 }}>{row.comment}</Text>}
      {formatDateTime(row.created_at) && <Text style={{ color: c.textMuted }}>{formatDateTime(row.created_at)}</Text>}
    </AppCard>)}
    {!ratings.isPending && !ratings.error && !entries.length && <EmptyState title="Chưa có dữ liệu đánh giá" />}
    {ratingsVisible && ratings.hasNextPage && <AppButton title="Tải thêm đánh giá" variant="secondary" loading={ratings.isFetchingNextPage} disabled={ratings.isFetching} onPress={() => void ratings.fetchNextPage()} />}
    <AppButton title="Làm mới thống kê và đánh giá" variant="ghost" disabled={stats.isFetching || ratings.isFetching} onPress={() => { void stats.refetch(); void ratings.refetch(); }} />
  </>;
}
