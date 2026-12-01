import { useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useMySubmissions } from "./submissions.queries";
import { SubmissionInfo } from "./submissions.components";
import { catalogErrorMessage } from "./queries";
import { ProposalHeading } from "./ProposalHeading";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { SessionSearchFields } from "./SessionSearchFields";
import { statusLabels, submissionStatus, type SubmissionFilters } from "./submissions.model";

export default function SubmissionsScreen() {
  const { colors: c } = useAppTheme();
  const [search, setSearch] = useState("");
  const [subjectId, setSubjectId] = useState<number>();
  const [status, setStatus] = useState<SubmissionFilters["status"]>();
  const term = useDebouncedSearch(search);
  const query = useMySubmissions({ q: term || undefined, subject_id: subjectId, status });
  const rows = canDisplayCachedRead(query.error) ? query.data?.pages.flatMap(p => p.contents ?? []) ?? [] : [];
  const seen = new Set<number>();
  const items = rows.filter(row => row.session_id == null || (!seen.has(row.session_id) && !!seen.add(row.session_id)));
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList data={items} keyboardShouldPersistTaps="handled" keyExtractor={(item, i) => String(item.session_id ?? `missing-${i}`)}
      contentContainerStyle={{ padding: 20, gap: 16, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
      ListHeaderComponent={<View style={{ gap: 20 }}><ProposalHeading title="Phiên đề xuất" description="Theo dõi câu hỏi đã gửi và phản hồi xét duyệt." />
        <AppButton icon="plus" title="Tạo phiên đề xuất" onPress={() => router.push("/question/classes")} />
        <SessionSearchFields label="Tìm mã phiên, tiêu đề, mô tả hoặc môn học" maxLength={200}
          search={search} onSearch={setSearch} subjectId={subjectId} onSubject={setSubjectId} />
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <AppButton title="Mọi trạng thái" compact variant="secondary" selected={status == null} onPress={() => setStatus(undefined)} />
          {submissionStatus.options.map(value => <AppButton key={value} title={statusLabels[value]} compact variant="secondary"
            selected={value === status} onPress={() => setStatus(value)} />)}
        </View>
        {query.error && <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
      ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title={term || subjectId || status ? "Không tìm thấy phiên phù hợp" : "Chưa có phiên đề xuất"} />}
      renderItem={({ item }) => <AppCard style={{ padding: 18, gap: 16 }}><SubmissionInfo item={item} /><AppButton compact icon="exam" title="Xem chi tiết" variant="secondary" disabled={item.session_id == null}
        onPress={() => router.push({ pathname: "/question/submission", params: { sessionId: String(item.session_id) } })} /></AppCard>}
      ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm" variant="secondary" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
  </SafeAreaView>;
}
