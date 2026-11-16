import { FlatList, RefreshControl, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { DEMO_MODE } from "@/demo";
import { DemoNotice } from "@/features/questionbank/components";
import { useMyExams } from "./queries";
import { examError } from "./service";
import { ExamInfo } from "./components";
export default function ExamsScreen({ fullSafeArea = false }: { fullSafeArea?: boolean }) {
  const query = useMyExams(); const { colors: c } = useAppTheme(); const role = useAuthStore(s => s.user?.role);
  if (!DEMO_MODE && role !== "LECTURER") return <ScreenContainer fullSafeArea={fullSafeArea}><Feedback tone="info" message="API tạo đề và danh sách đề của tôi dành cho giảng viên. Tài khoản sinh viên không có quyền tạo đề." /></ScreenContainer>;
  const rows = query.data?.pages.flatMap(p => p.items ?? []) ?? [];
  return <SafeAreaView edges={fullSafeArea ? ["top", "bottom"] : ["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList
    data={rows} keyExtractor={(row, i) => `${row.exam_id ?? "missing"}:${i}`} contentContainerStyle={{ padding: 20, gap: 16, flexGrow: 1 }}
    refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
    ListHeaderComponent={<View style={{ gap: 16 }}><DemoNotice /><AppButton icon="plus" title="Tạo đề thi" onPress={() => router.push("/question/exam-generate")} />
      {query.error && <ErrorState message={examError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}</View>}
    ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Chưa có đề thi" />}
    renderItem={({ item }) => <AppCard><ExamInfo exam={item} /><AppButton icon="exam" title="Xem đề thi" variant="secondary" disabled={item.exam_id == null} onPress={() => router.push({ pathname: "/question/exam-detail", params: { examId: String(item.exam_id) } })} /></AppCard>}
    ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm đề" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
  </SafeAreaView>;
}
