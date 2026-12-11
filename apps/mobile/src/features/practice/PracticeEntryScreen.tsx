import { useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState } from "@/components/ui";
import { canDisplayCachedRead } from "@/api/cache-access";
import { SessionSearchFields } from "@/features/questionbank/SessionSearchFields";
import { routeId } from "@/features/questionbank/model";
import { catalogErrorMessage } from "@/features/questionbank/queries";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useAppTheme } from "@/theme/useAppTheme";
import { softSurface } from "@/theme/surfaces";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";
import { Icon } from "@/components/design";
import { PostSkeleton } from "@/features/social/PostSkeleton";
import { usePracticeCatalog } from "./queries";

type CatalogItem = { session_id?: number | null; title?: string | null; session_code?: string | null; subject_code?: string | null; subject_name?: string | null; content?: string | null; question_counts?: number | null };

export default function PracticeEntryScreen() {
  const { colors: c } = useAppTheme();
  const top = useBackToTop();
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
  const filtered = !!(term || subjectId);
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <FlatList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} data={items} keyExtractor={(item, i) => String(item.session_id ?? `missing-${i}`)}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32, gap: 10, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
      onEndReached={() => { if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }} onEndReachedThreshold={0.4}
      ListHeaderComponent={<View style={{ gap: 14, paddingBottom: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 24, lineHeight: 30, fontWeight: "700", letterSpacing: -0.4 }}>Kho luyện tập</Text>
            <Text style={{ color: c.textMuted, fontSize: 13 }}>Các bộ câu hỏi đã được giảng viên duyệt</Text>
          </View>
          <AppButton compact iconOnly icon="identity" title={manual ? "Đóng ô nhập mã" : "Mở bộ bằng mã số"} variant="ghost" selected={manual} onPress={() => setManual(!manual)} />
        </View>
        {manual && <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}><AppTextInput label="Mã số bộ câu hỏi" placeholder="Ví dụ: 128" keyboardType="number-pad" value={value} error={error} autoFocus
            onChangeText={text => { setValue(text); setError(undefined); }} /></View>
          <AppButton compact title="Mở" onPress={() => {
            const id = routeId(value.trim());
            if (id == null) setError("Mã số không hợp lệ"); else open(id);
          }} />
        </View>}
        <SessionSearchFields label="Tìm theo tên hoặc mã bộ câu hỏi" maxLength={120} search={search} onSearch={setSearch}
          subjectId={subjectId} onSubject={setSubjectId} />
        {!query.isPending && !query.error && items.length > 0 && <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "600" }}>
          {items.length}{query.hasNextPage ? "+" : ""} BỘ CÂU HỎI</Text>}
        {query.error && <ErrorState message={catalogErrorMessage(query.error)}
          onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}
      </View>}
      ListEmptyComponent={query.isPending ? <PostSkeleton count={2} /> : query.error ? undefined : <AppCard style={{ padding: 0, gap: 0 }}>
        <EmptyState title={filtered ? "Không tìm thấy bộ câu hỏi phù hợp" : "Chưa có bộ câu hỏi nào"}
          description={filtered ? "Thử từ khóa hoặc môn học khác." : "Khi giảng viên duyệt xong một phiên đề xuất, bộ câu hỏi sẽ xuất hiện ở đây."} />
        {filtered && <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}><AppButton compact icon="close" title="Bỏ lọc" variant="secondary" onPress={() => { setSearch(""); setSubjectId(undefined); }} /></View>}
      </AppCard>}
      renderItem={({ item }) => <PracticeSetCard item={item} onOpen={open} />}
      ListFooterComponent={query.hasNextPage ? <AppButton title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage}
        disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
    <BackToTopButton visible={top.show} onPress={top.scrollTop} />
  </SafeAreaView>;
}

function PracticeSetCard({ item, onOpen }: { item: CatalogItem; onOpen: (id: number) => void }) {
  const { colors: c, isDark } = useAppTheme();
  const id = item.session_id;
  const title = item.title || item.session_code || "Bộ câu hỏi";
  return <Pressable accessibilityRole="button" accessibilityLabel={`Mở bộ câu hỏi ${title}${item.question_counts != null ? `, ${item.question_counts} câu` : ""}`}
    accessibilityState={{ disabled: id == null }} disabled={id == null} onPress={() => { if (id) onOpen(id); }}
    style={({ pressed }) => ({ ...softSurface(c, isDark), backgroundColor: c.surface, borderRadius: 18, padding: 14, flexDirection: "row", alignItems: "center", gap: 12,
      opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
    <View style={{ width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft, gap: 0 }}>
      {item.question_counts != null ? <>
        <Text style={{ color: c.primaryDark, fontSize: 18, lineHeight: 21, fontWeight: "800" }}>{item.question_counts}</Text>
        <Text style={{ color: c.primaryDark, fontSize: 9, fontWeight: "700" }}>CÂU</Text>
      </> : <Icon name="target" size={22} color={c.primaryDark} />}
    </View>
    <View style={{ flex: 1, gap: 3 }}>
      <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 15, lineHeight: 21, fontWeight: "700" }}>{title}</Text>
      {item.content && <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 13 }}>{item.content}</Text>}
      {(item.subject_code || item.subject_name) && <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Icon name="book" size={11} color={c.primaryDark} />
        <Text numberOfLines={1} style={{ flexShrink: 1, color: c.primaryDark, fontSize: 12, fontWeight: "600" }}>{item.subject_code || item.subject_name}</Text>
      </View>}
    </View>
    <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: c.primaryDark }}>
      <Icon name="play" size={14} color={c.onHero} />
    </View>
  </Pressable>;
}
