import { FlatList, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { ProposalHeading } from "@/features/questionbank/ProposalHeading";
import { SubmissionStatus } from "@/features/questionbank/submissions.components";
import { errorMessage } from "@/utils/errors";
import { useReviewable, useReviewer } from "./queries";
export default function ReviewListScreen() {
  const { colors: c } = useAppTheme(); const { allowed } = useReviewer(); const query = useReviewable();
  if (!allowed) return <ScreenContainer><Feedback tone="info" message="Xét duyệt chỉ dành cho giảng viên trong Live Mode." /></ScreenContainer>;
  const seen = new Set<number>(); const rows = (query.data?.pages.flatMap(p => p.items ?? []) ?? []).filter(v => v.session_id == null || !seen.has(v.session_id) && !!seen.add(v.session_id));
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}><FlatList data={rows} keyExtractor={(item, i) => String(item.session_id ?? i)} contentContainerStyle={{ padding: 20, gap: 16, flexGrow: 1 }} refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
    ListHeaderComponent={<View style={{ gap: 15 }}><ProposalHeading title="Xét duyệt câu hỏi" description="Các phiên thuộc lớp học phần bạn phụ trách." icon="check" />{query.error && <ErrorState message={errorMessage(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}</View>}
    ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Không có phiên cần duyệt" />}
    renderItem={({ item }) => <AppCard><SubmissionStatus status={item.status} /><Text style={{ color: c.textPrimary, fontSize: 19, fontWeight: "600" }}>{item.title ?? "Phiên chưa có tiêu đề"}</Text>{[item.author?.full_name, item.topic, item.subject_code, item.class_code, item.semester_name].filter(Boolean).map((value, i) => <Text key={i} style={{ color: c.textMuted }}>{value}</Text>)}<AppButton icon="search" title="Mở để xét duyệt" disabled={item.session_id == null} onPress={() => router.push({ pathname: "/question/review-detail", params: { sessionId: String(item.session_id) } })} /></AppCard>}
    ListFooterComponent={query.hasNextPage ? <AppButton title="Tải thêm" loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} /></SafeAreaView>;
}
