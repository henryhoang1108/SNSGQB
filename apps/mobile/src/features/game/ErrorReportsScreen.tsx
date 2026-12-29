import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { routeId } from "@/features/questionbank/model";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Chip, SearchField } from "@/components/Chip";
import { Icon } from "@/components/design";
import { SocialSheet } from "@/features/social/SocialSheet";
import { SocialImage } from "@/features/social/components";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { errorMessage } from "@/utils/errors";
import { formatDateTime } from "@/utils/date-time";
import {
  errorReportStatusLabels,
  useErrorReportCounts,
  useErrorReportDetail,
  useErrorReportGroups,
  useErrorReportOwner,
  useMyErrorReports,
  useReviewErrorReport,
  type ErrorReportStatus,
} from "./error-reports";

export default function ErrorReportsScreen() {
  const role = useAuthStore(s => s.user?.role);
  return role === "LECTURER" ? <ReviewerErrorReports /> : <StudentErrorReports />;
}

function StudentErrorReports() {
  const { colors: c } = useAppTheme();
  const query = useMyErrorReports();
  const items = query.data?.pages.flatMap(page => page.items) ?? [];
  return <ScreenContainer refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}>
    <View style={{ gap: 6 }}>
      <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 22, fontWeight: "800" }}>Báo lỗi của tôi</Text>
      <Text style={{ color: c.textMuted, fontSize: 13.5, lineHeight: 20 }}>Các phiếu Thợ săn lỗi bạn đã gửi và trạng thái xử lý.</Text>
    </View>
    {query.isPending && <LoadingState />}
    {query.error && <ErrorState message={errorMessage(query.error, "Chưa tải được danh sách báo lỗi.")} onRetry={() => void query.refetch()} />}
    {!query.isPending && !query.error && items.length === 0 && <EmptyState title="Chưa có báo lỗi nào" description="Khi bạn báo sai sót cho một câu hỏi, phiếu sẽ xuất hiện tại đây." />}
    {items.map((item, index) => (
      <AppCard key={`${item.question_id ?? "q"}-${item.submitted_at ?? index}`} style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: c.primaryDark, fontSize: 12.5, fontWeight: "700" }}>{item.subject_name || "Câu hỏi"}</Text>
          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: item.reviewed ? c.primarySoft : c.accentSoft }}>
            <Text style={{ color: item.reviewed ? c.primaryDark : c.warning, fontSize: 11.5, fontWeight: "700" }}>{item.reviewed ? "Đã xử lý" : "Đang chờ"}</Text>
          </View>
        </View>
        {!!item.content && <Text numberOfLines={3} style={{ color: c.textPrimary, fontSize: 14.5, fontWeight: "600", lineHeight: 20 }}>{item.content}</Text>}
        {!!item.description && <Text style={{ color: c.textSecondary, fontSize: 13.5, lineHeight: 19 }}>Phản ánh: {item.description}</Text>}
        {!!item.submitted_at && <Text style={{ color: c.textMuted, fontSize: 12 }}>{formatDateTime(item.submitted_at)}</Text>}
      </AppCard>
    ))}
    {query.hasNextPage && <AppButton compact variant="secondary" title="Tải thêm" loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />}
  </ScreenContainer>;
}

function ReviewerErrorReports() {
  const { colors: c } = useAppTheme();
  const owner = useErrorReportOwner();
  const params = useLocalSearchParams<{ questionId?: string }>();
  const initialQuestionId = routeId(params.questionId);
  const [status, setStatus] = useState<ErrorReportStatus>("PENDING");
  const [search, setSearch] = useState("");
  const [selectedQuestionId, setSelectedQuestionId] = useState<number | null>(initialQuestionId);
  useEffect(() => {
    if (initialQuestionId != null) setSelectedQuestionId(initialQuestionId);
  }, [initialQuestionId]);
  const counts = useErrorReportCounts();
  const groups = useErrorReportGroups(status, search);
  const items = groups.data?.pages.flatMap(page => page.items) ?? [];

  return <ScreenContainer refreshControl={<RefreshControl refreshing={groups.isRefetching && !groups.isFetchingNextPage} onRefresh={() => { void counts.refetch(); void groups.refetch(); }} tintColor={c.primaryDark} />}>
    <View style={{ gap: 6 }}>
      <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 22, fontWeight: "800" }}>Xét duyệt báo lỗi</Text>
      <Text style={{ color: c.textMuted, fontSize: 13.5, lineHeight: 20 }}>Đối chiếu đáp án và xử lý các phiếu Thợ săn lỗi theo từng câu hỏi.</Text>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {(["PENDING", "CONFIRMED", "REJECTED"] as const).map(value => {
        const count = value === "PENDING" ? counts.data?.pending : value === "CONFIRMED" ? counts.data?.confirmed : counts.data?.rejected;
        return <Chip key={value} title={errorReportStatusLabels[value]} count={count} selected={status === value} onPress={() => setStatus(value)} />;
      })}
    </ScrollView>
    <SearchField label="Tìm câu hỏi báo lỗi" placeholder="Tìm theo nội dung câu hỏi…" value={search} onChangeText={setSearch} />
    {groups.isPending && <LoadingState />}
    {groups.error && <ErrorState message={errorMessage(groups.error, "Chưa tải được danh sách báo lỗi.")} onRetry={() => void groups.refetch()} />}
    {!groups.isPending && !groups.error && items.length === 0 && <EmptyState title="Không có phiếu báo lỗi" description="Chưa có câu hỏi nào ở trạng thái này." />}
    {items.map((item, index) => (
      <Pressable key={`${item.question_id ?? index}`} accessibilityRole="button" onPress={() => { if (item.question_id != null) setSelectedQuestionId(item.question_id); }}
        style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
        <AppCard style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: c.primaryDark, fontSize: 12.5, fontWeight: "700" }}>
              {[item.subject_name, item.class_code].filter(Boolean).join(" · ") || `Câu hỏi #${item.question_id ?? ""}`}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {item.confirmed_error && <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: c.accentSoft }}>
                <Text style={{ color: c.danger, fontSize: 11, fontWeight: "700" }}>Đã thu hồi</Text>
              </View>}
              <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: c.surfaceMuted }}>
                <Text style={{ color: c.textPrimary, fontSize: 11.5, fontWeight: "700" }}>{item.report_count ?? 0} phiếu</Text>
              </View>
            </View>
          </View>
          <Text numberOfLines={3} style={{ color: c.textPrimary, fontSize: 14.5, fontWeight: "600", lineHeight: 20 }}>{item.content || "Không có nội dung"}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{formatDateTime(item.last_activity) || ""}</Text>
            <Icon name="chevron" size={14} color={c.textMuted} />
          </View>
        </AppCard>
      </Pressable>
    ))}
    {groups.hasNextPage && <AppButton compact variant="secondary" title="Tải thêm" loading={groups.isFetchingNextPage} onPress={() => void groups.fetchNextPage()} />}
    {selectedQuestionId != null && owner && <ErrorReportDetailSheet owner={owner} questionId={selectedQuestionId} onClose={() => setSelectedQuestionId(null)} />}
  </ScreenContainer>;
}

function ErrorReportDetailSheet({ owner, questionId, onClose }: { owner: string; questionId: number; onClose: () => void }) {
  const { colors: c } = useAppTheme();
  const detail = useErrorReportDetail(questionId);
  const review = useReviewErrorReport();
  const [notesByKey, setNotesByKey] = useState<Record<string, string>>({});
  const [reviewError, setReviewError] = useState<string | null>(null);
  const data = detail.data;

  const submitDecision = (reportKey: string, confirmed: boolean) => {
    if (review.isPending) return;
    setReviewError(null);
    review.mutate({ owner, questionId, input: { report_key: reportKey, confirmed, notes: notesByKey[reportKey]?.trim() || undefined } }, {
      onError: err => setReviewError(errorMessage(err, "Chưa gửi được quyết định xét duyệt.")),
    });
  };

  return <SocialSheet title={`Câu hỏi #${questionId}`} busy={review.isPending} onClose={onClose}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      {detail.isPending && <LoadingState />}
      {detail.error && <ErrorState message={errorMessage(detail.error, "Chưa tải được chi tiết báo lỗi.")} onRetry={() => void detail.refetch()} />}
      {data && <>
        <AppCard style={{ gap: 8 }}>
          <Text style={{ color: c.primaryDark, fontSize: 12.5, fontWeight: "700" }}>{[data.subject_name, data.class_code].filter(Boolean).join(" · ")}</Text>
          <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "700", lineHeight: 22 }}>{data.content}</Text>
          {data.image_urls?.map((uri, i) => <SocialImage key={`${uri}-${i}`} uri={uri} />)}
          {data.options?.map((opt, i) => (
            <View key={opt.key ?? i} style={{ padding: 10, borderRadius: 12, backgroundColor: opt.is_correct ? c.primarySoft : c.surfaceMuted, gap: 4 }}>
              <Text style={{ color: opt.is_correct ? c.primaryDark : c.textPrimary, fontSize: 14, fontWeight: opt.is_correct ? "700" : "500" }}>
                {[opt.key ? `${opt.key}.` : null, opt.text, opt.is_correct ? "✓" : null].filter(Boolean).join(" ")}
              </Text>
              {opt.media_url && <SocialImage uri={opt.media_url} />}
            </View>
          ))}
          {!!data.explanation && <Text style={{ color: c.textSecondary, fontSize: 13.5, lineHeight: 20 }}>Lời giải: {data.explanation}</Text>}
        </AppCard>
        <Feedback tone="error" message={reviewError} />
        <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "700" }}>Các phiếu phản ánh ({data.reports.length})</Text>
        {data.reports.map((report, i) => {
          const key = report.report_key ?? String(i);
          const pending = report.status === "PENDING";
          return <AppCard key={key} style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>{report.staff_request ? "Đề nghị xung đột đáp án" : "Phiếu sinh viên"}</Text>
              {report.status && <Text style={{ color: report.status === "CONFIRMED" ? c.danger : report.status === "REJECTED" ? c.textMuted : c.warning, fontSize: 12, fontWeight: "700" }}>
                {errorReportStatusLabels[report.status]}
              </Text>}
            </View>
            <Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20 }}>{report.description || "Không có mô tả"}</Text>
            {!!report.review_note && <Text style={{ color: c.textSecondary, fontSize: 13 }}>Ghi chú duyệt: {report.review_note}</Text>}
            {!!report.created_at && <Text style={{ color: c.textMuted, fontSize: 11.5 }}>{formatDateTime(report.created_at)}</Text>}
            {pending && report.report_key && <View style={{ gap: 8, paddingTop: 4 }}>
              <AppTextInput label="Ghi chú xét duyệt (tùy chọn)" value={notesByKey[key] ?? ""} onChangeText={text => setNotesByKey(prev => ({ ...prev, [key]: text }))}
                placeholder="Nhập ghi chú đối chiếu đáp án…" maxLength={500} editable={!review.isPending} />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <AppButton compact variant="secondary" title="Bác bỏ" style={{ flex: 1 }} disabled={review.isPending} loading={review.isPending}
                  onPress={() => submitDecision(report.report_key!, false)} />
                <AppButton compact title="Xác nhận sai sót" style={{ flex: 1 }} disabled={review.isPending} loading={review.isPending}
                  onPress={() => submitDecision(report.report_key!, true)} />
              </View>
            </View>}
          </AppCard>;
        })}
      </>}
    </ScrollView>
  </SocialSheet>;
}
