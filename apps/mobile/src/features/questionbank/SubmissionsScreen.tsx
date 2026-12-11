import { useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState } from "@/components/ui";
import { Icon } from "@/components/design";
import { Chip } from "@/components/Chip";
import { useAppTheme } from "@/theme/useAppTheme";
import { softSurface } from "@/theme/surfaces";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";
import { PostSkeleton } from "@/features/social/PostSkeleton";
import { formatRelativeTime } from "@/utils/date-time";
import { useMySubmissions } from "./submissions.queries";
import { SubmissionStatus } from "./submissions.components";
import { catalogErrorMessage } from "./queries";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { SessionSearchFields } from "./SessionSearchFields";
import { statusLabels, submissionStatus, type SubmissionFilters, type SubmissionSummary } from "./submissions.model";

export default function SubmissionsScreen() {
  const { colors: c } = useAppTheme();
  const top = useBackToTop();
  const [search, setSearch] = useState("");
  const [subjectId, setSubjectId] = useState<number>();
  const [status, setStatus] = useState<SubmissionFilters["status"]>();
  const term = useDebouncedSearch(search);
  const query = useMySubmissions({ q: term || undefined, subject_id: subjectId, status });
  const rows = canDisplayCachedRead(query.error) ? query.data?.pages.flatMap(p => p.contents ?? []) ?? [] : [];
  const seen = new Set<number>();
  const items = rows.filter(row => row.session_id == null || (!seen.has(row.session_id) && !!seen.add(row.session_id)));
  const filtered = !!(term || subjectId || status);
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <FlatList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} data={items} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      keyExtractor={(item, i) => String(item.session_id ?? `missing-${i}`)}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32, gap: 12, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
      onEndReached={() => { if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }} onEndReachedThreshold={0.4}
      ListHeaderComponent={<View style={{ gap: 14, paddingBottom: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 26, lineHeight: 32, fontWeight: "800", letterSpacing: -0.5 }}>Phiên đề xuất</Text>
            <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 13 }}>Câu hỏi bạn đã gửi và kết quả duyệt</Text>
          </View>
          <AppButton iconOnly icon="plus" style={{ borderRadius: 24 }} title="Tạo phiên đề xuất" accessibilityLabel="Tạo phiên đề xuất" onPress={() => router.push("/question/classes")} />
        </View>
        <SessionSearchFields label="Tìm mã phiên, tiêu đề hoặc môn học" maxLength={200}
          search={search} onSearch={setSearch} subjectId={subjectId} onSubject={setSubjectId} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip title="Mọi trạng thái" label="Tất cả" selected={status == null} onPress={() => setStatus(undefined)} />
          {submissionStatus.options.map(value => <Chip key={value} title={statusLabels[value]} selected={value === status} onPress={() => setStatus(value === status ? undefined : value)} />)}
        </ScrollView>
        {query.error && <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
      ListEmptyComponent={query.isPending ? <PostSkeleton count={2} /> : query.error ? undefined : <AppCard style={{ padding: 0, gap: 0 }}>
        <EmptyState title={filtered ? "Không tìm thấy phiên phù hợp" : "Bạn chưa gửi phiên đề xuất nào"}
          description={filtered ? "Thử đổi từ khóa, môn học hoặc trạng thái." : "Chọn lớp học phần rồi soạn vài câu hỏi để giảng viên duyệt."} />
        <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
          {filtered ? <AppButton compact icon="close" title="Bỏ lọc" variant="secondary" onPress={() => { setSearch(""); setSubjectId(undefined); setStatus(undefined); }} />
            : <AppButton compact icon="plus" title="Tạo phiên đầu tiên" onPress={() => router.push("/question/classes")} />}
        </View>
      </AppCard>}
      renderItem={({ item }) => <SubmissionCard item={item} />}
      ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
    <BackToTopButton visible={top.show} onPress={top.scrollTop} />
  </SafeAreaView>;
}

function SubmissionCard({ item }: { item: SubmissionSummary }) {
  const { colors: c, isDark } = useAppTheme();
  const total = item.question_counts ?? null; const approved = item.approved_question_count ?? null;
  const time = formatRelativeTime(item.created_at);
  const open = item.session_id == null ? undefined : () => router.push({ pathname: "/question/submission", params: { sessionId: String(item.session_id) } });
  return <Pressable accessibilityRole="button" accessibilityLabel={`Xem chi tiết phiên ${item.title || item.session_code || ""}`} accessibilityState={{ disabled: !open }} disabled={!open} onPress={open}
    style={({ pressed }) => ({ ...softSurface(c, isDark), backgroundColor: c.surface, borderRadius: 20, padding: 16, gap: 10, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <SubmissionStatus status={item.status} />
      <View style={{ flex: 1 }} />
      {time && <Text style={{ color: c.textMuted, fontSize: 12 }}>{time}</Text>}
    </View>
    <View style={{ gap: 3 }}>
      <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 16, lineHeight: 22, fontWeight: "700" }}>{item.title || "Chưa có tiêu đề"}</Text>
      {item.content && <Text numberOfLines={2} style={{ color: c.textMuted, fontSize: 13, lineHeight: 19 }}>{item.content}</Text>}
    </View>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      {(item.subject_code || item.subject_name) && <Meta icon="book" text={item.subject_code || item.subject_name!} />}
      {item.class_code && <Meta icon="people" text={item.class_code} />}
      {item.session_code && <Meta icon="exam" text={item.session_code} />}
    </View>
    {total != null && total > 0 && <View style={{ gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.divider }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Text style={{ flex: 1, color: c.textPrimary, fontSize: 13, fontWeight: "600" }}>{total} câu hỏi</Text>
        {approved != null && <Text style={{ color: approved > 0 ? c.success : c.textMuted, fontSize: 12, fontWeight: "600" }}>{approved} được duyệt</Text>}
        <Icon name="chevron" size={14} color={c.textMuted} />
      </View>
      {approved != null && <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceMuted, overflow: "hidden" }}>
        <View style={{ width: `${Math.min(100, (approved / total) * 100)}%`, height: "100%", backgroundColor: c.success, borderRadius: 3 }} />
      </View>}
    </View>}
  </Pressable>;
}

function Meta({ icon, text }: { icon: "book" | "people" | "exam"; text: string }) {
  const { colors: c } = useAppTheme();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 24, borderRadius: 8, backgroundColor: c.surfaceMuted, maxWidth: "100%" }}>
    <Icon name={icon} size={11} color={c.textMuted} /><Text numberOfLines={1} style={{ flexShrink: 1, color: c.textPrimary, fontSize: 11, fontWeight: "500" }}>{text}</Text>
  </View>;
}
