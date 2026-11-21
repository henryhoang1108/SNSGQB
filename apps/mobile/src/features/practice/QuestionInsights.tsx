import { canDisplayCachedRead } from "@/api/cache-access";
import { Text } from "react-native";
import { AppButton, AppCard, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { Metrics } from "./components";
import { useQuestionRatings, useQuestionStatistics } from "./queries";
import { practiceError } from "./service";
export default function QuestionInsights({ questionId }: { questionId: number | null }) {
  const { colors: c, typography } = useAppTheme();
  const stats = useQuestionStatistics(questionId);
  const ratings = useQuestionRatings(questionId);
  const s = stats.data;
  const entries = ratings.data?.pages.flatMap(p => p.items ?? []) ?? [];
  if (questionId == null) return <EmptyState title="Thiếu ID câu hỏi để xem thống kê và đánh giá" />;
  return <>
    <Text style={{ ...typography.subheading, color: c.textPrimary }}>Thống kê từ backend</Text>
    {stats.error && <ErrorState message={practiceError(stats.error)} onRetry={() => void stats.refetch()} />}
    {stats.isPending ? <LoadingState /> : (!stats.error || (stats.data && canDisplayCachedRead(stats.error))) && <AppCard>
      {s?.total_answer != null && <Text style={{ color: c.textPrimary }}>Lượt trả lời: {s.total_answer}</Text>}
      {s?.correct_rate != null && <Text style={{ color: c.textPrimary }}>Tỷ lệ đúng (0–1): {s.correct_rate}</Text>}
      <Metrics title="Phân bố phương án" values={s?.option_distribution} />
      {s?.rating_summary?.avg_rating != null && <Text style={{ color: c.textPrimary }}>Điểm trung bình: {s.rating_summary.avg_rating}/4</Text>}
      {s?.rating_summary?.total_ratings != null && <Text style={{ color: c.textPrimary }}>Lượt đánh giá: {s.rating_summary.total_ratings}</Text>}
      <Metrics title="Phân bố điểm đánh giá (0–4)" values={s?.rating_summary?.distribution} />
      {(!s || !Object.values(s).some(v => v != null)) && <EmptyState title="Backend chưa trả chỉ số thống kê" />}
    </AppCard>}
    <Text style={{ ...typography.subheading, color: c.textPrimary }}>Đánh giá của người học</Text>
    {ratings.isPending && <LoadingState />}
    {ratings.error && <ErrorState message={practiceError(ratings.error)} onRetry={() => { void (ratings.isFetchNextPageError ? ratings.fetchNextPage() : ratings.refetch()); }} />}
    {entries.map((row, i) => <AppCard key={`${row.user_id ?? "rating"}:${i}`}>
      <Text style={{ color: c.textPrimary }}>{row.reviewer_name ?? "Người học"}</Text>
      {row.rating != null && <Text style={{ color: c.primaryDark }}>Điểm: {row.rating}/4</Text>}
      {row.comment != null && <Text style={{ color: c.textPrimary, lineHeight: 24 }}>{row.comment}</Text>}
      {row.created_at != null && <Text style={{ color: c.textMuted }}>{row.created_at}</Text>}
    </AppCard>)}
    {!ratings.isPending && !ratings.error && !entries.length && <EmptyState title="Chưa có dữ liệu đánh giá" />}
    {ratings.hasNextPage && <AppButton title="Tải thêm đánh giá" variant="secondary" loading={ratings.isFetchingNextPage} disabled={ratings.isFetchingNextPage} onPress={() => void ratings.fetchNextPage()} />}
    <AppButton title="Làm mới thống kê và đánh giá" variant="ghost" disabled={stats.isFetching || ratings.isFetching} onPress={() => { void stats.refetch(); void ratings.refetch(); }} />
  </>;
}
