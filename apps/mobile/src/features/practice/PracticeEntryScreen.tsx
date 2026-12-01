import { useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { canDisplayCachedRead } from "@/api/cache-access";
import { SessionSearchFields } from "@/features/questionbank/SessionSearchFields";
import { routeId } from "@/features/questionbank/model";
import { catalogErrorMessage } from "@/features/questionbank/queries";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useAppTheme } from "@/theme/useAppTheme";
import { usePracticeCatalog } from "./queries";

export default function PracticeEntryScreen() {
  const { colors, typography } = useAppTheme();
  const [search, setSearch] = useState("");
  const [subjectId, setSubjectId] = useState<number>();
  const term = useDebouncedSearch(search);
  const query = usePracticeCatalog({ q: term || undefined, subject_id: subjectId });
  const rows = canDisplayCachedRead(query.error) ? query.data?.pages.flatMap(page => page.contents ?? []) ?? [] : [];
  const seen = new Set<number>();
  const items = rows.filter(row => row.session_id == null || (!seen.has(row.session_id) && !!seen.add(row.session_id)));
  const [manual, setManual] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | undefined>();
  const open = (id: number) => router.push({ pathname: "/question/practice-session", params: { sessionId: String(id) } });
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
    <FlatList data={items} keyExtractor={(item, i) => String(item.session_id ?? `missing-${i}`)}
      keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} />}
      ListHeaderComponent={<View style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={{ ...typography.heading, color: colors.textPrimary }}>Kho luyện tập</Text>
        <SessionSearchFields label="Tìm theo tiêu đề hoặc mã phiên" maxLength={120} search={search} onSearch={setSearch}
          subjectId={subjectId} onSubject={setSubjectId} />
        <AppButton title={manual ? "Đóng ô nhập ID" : "Mở phiên bằng ID"} compact variant="ghost" onPress={() => setManual(!manual)} />
        {manual && <>
          <AppTextInput label="ID phiên được cung cấp" keyboardType="number-pad" value={value} error={error}
            onChangeText={text => { setValue(text); setError(undefined); }} />
          <AppButton title="Kiểm tra và mở phiên" onPress={() => {
            const id = routeId(value.trim());
            if (id == null) setError("Nhập ID nguyên dương hợp lệ"); else open(id);
          }} />
        </>}
        {query.error && <ErrorState message={catalogErrorMessage(query.error)}
          onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}
      </View>}
      ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState
        title={term || subjectId ? "Không tìm thấy bộ câu hỏi phù hợp" : "Chưa có bộ câu hỏi đã chốt"} />}
      renderItem={({ item }) => <AppCard>
        <Text style={{ ...typography.subheading, color: colors.textPrimary }}>{item.title || item.session_code || "Bộ câu hỏi"}</Text>
        {item.session_code && <Text selectable style={{ color: colors.textMuted }}>{item.session_code}</Text>}
        {(item.subject_code || item.subject_name) && <Text style={{ color: colors.textPrimary }}>{[item.subject_code, item.subject_name].filter(Boolean).join(" · ")}</Text>}
        {item.content && <Text numberOfLines={3} style={{ color: colors.textMuted }}>{item.content}</Text>}
        {item.question_counts != null && <Text style={{ color: colors.textMuted }}>{item.question_counts} câu hỏi</Text>}
        <AppButton title="Mở bộ câu hỏi" icon="book" variant="secondary" disabled={item.session_id == null} onPress={() => { if (item.session_id) open(item.session_id); }} />
      </AppCard>}
      ListFooterComponent={query.hasNextPage ? <AppButton title="Tải thêm" variant="secondary" loading={query.isFetchingNextPage}
        disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
  </SafeAreaView>;
}
