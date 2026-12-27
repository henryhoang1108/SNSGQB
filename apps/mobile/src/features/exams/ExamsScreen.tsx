import { useTabBarInset } from "@/components/TabBarInset";
import { useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useSubjects } from "@/features/questionbank/queries";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { Chip } from "@/components/Chip";
import { ListHero, PressableCard } from "@/components/PressableCard";
import { useExamBank, useExamClasses, useExamOwner, useMyExams } from "./queries";
import { examError } from "./service";
import type { ExamFilters } from "./model";
import { ExamInfo, ExamStatistic } from "./components";
import { ExamExportPanel } from "./ExamExportPanel";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";

export default function ExamsScreen({ fullSafeArea = false }: { fullSafeArea?: boolean }) {
  const owner = useExamOwner();
  const role = useAuthStore(s => s.user?.role);
  if (!owner || role !== "LECTURER") return <ScreenContainer fullSafeArea={fullSafeArea}><Feedback tone="info" message="Quản lý đề thi dành cho giảng viên." /></ScreenContainer>;
  return <ExamList key={owner} owner={owner} fullSafeArea={fullSafeArea} />;
}

function ExamList({ owner, fullSafeArea }: { owner: string; fullSafeArea: boolean }) {
  const { colors } = useAppTheme(); const tab = useTabBarInset();
  const top = useBackToTop();
  const [filters, setFilters] = useState<ExamFilters>({});
  const [picking, setPicking] = useState(false);
  const [showBank, setShowBank] = useState(false);
  const subjects = useSubjects(picking || filters.subject_id != null);
  const choices = canDisplayCachedRead(subjects.error) ? subjects.data ?? [] : [];
  const selected = choices.find(s => s.subject_id === filters.subject_id);
  const classes = useExamClasses(filters.subject_id != null);
  const canExportSubject = canDisplayCachedRead(classes.error) && classes.data?.some(c => c.subject_id === filters.subject_id && c.active_semester !== false);
  const bank = useExamBank(showBank ? filters.subject_id ?? null : null);
  const stock = canDisplayCachedRead(bank.error) ? bank.data : undefined;
  const query = useMyExams(filters);
  const data = canDisplayCachedRead(query.error) ? query.data : undefined;
  const page = data?.pagination;
  const items = data?.items ?? [];
  const totalQuestions = items.reduce((sum, exam) => sum + (exam.question_count ?? 0), 0);
  function choose(subject?: number) { setFilters({ subject_id: subject }); setPicking(false); setShowBank(false); }
  return <SafeAreaView edges={tab.edges(!!fullSafeArea)} style={{ flex: 1, backgroundColor: colors.background }}>
    <FlatList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} data={data?.items ?? []} keyExtractor={(row,i) => String(row.exam_id ?? `missing-${i}`)}
      contentContainerStyle={{ padding: 20, paddingBottom: 20 + tab.space, gap: 16, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
      ListHeaderComponent={<View style={{ gap: 14 }}>
        <ListHero title="Đề thi" description="Tạo đề từ ngân hàng câu hỏi, xem lại và xuất PDF/Excel"
          stats={data ? [{ label: page?.has_next || page?.has_prev ? "Đề trên trang này" : "Đề thi", value: String(items.length) },
            { label: "Tổng số câu", value: String(totalQuestions) }] : undefined}
          action={{ title: "Tạo đề thi", icon: "plus", onPress: () => router.push("/question/exam-generate") }} />
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <Chip title={selected?.name ?? "Tất cả môn học"} icon="book" selected={picking || filters.subject_id != null} onPress={() => setPicking(!picking)} />
          {filters.subject_id != null && <Chip title={showBank ? "Ẩn thống kê ngân hàng" : "Xem thống kê ngân hàng"} icon="target" selected={showBank} onPress={() => setShowBank(!showBank)} />}
        </View>
        {picking && <AppCard style={{ padding: 14, gap: 10 }}>
          <Text style={{ color: colors.textMuted, fontSize: 12.5, fontWeight: "700" }}>Lọc theo môn học</Text>
          {subjects.isPending && <LoadingState />}
          {subjects.error && <ErrorState message={examError(subjects.error)} onRetry={() => void subjects.refetch()} />}
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            <Chip title="Hiển thị mọi môn" selected={filters.subject_id == null} onPress={() => choose()} />
            {choices.map((s,i) => <Chip key={s.subject_id ?? i} title={[s.code,s.name].filter(Boolean).join(" · ") || "Môn học"}
              selected={s.subject_id === filters.subject_id} disabled={s.subject_id == null} onPress={() => choose(s.subject_id!)} />)}
          </View>
        </AppCard>}
        {filters.subject_id != null && <>
          {showBank && <AppCard>
            {bank.isPending && <LoadingState />}
            {bank.error && <ErrorState message={examError(bank.error)} onRetry={() => void bank.refetch()} />}
            {stock?.total_questions != null && <Text style={{ color: colors.textPrimary }}>{stock.total_questions} câu có thể tạo đề</Text>}
            <ExamStatistic statistic={stock?.statistic} />
            {stock?.topics?.map(topic => <View key={topic.topic_id ?? "untagged"}>
              <Text style={{ color: colors.textPrimary }}>{topic.topic_name || "Chưa gắn chủ đề"}{topic.total_questions != null && ` · ${topic.total_questions} câu`}</Text>
              <ExamStatistic statistic={topic.statistic} />
            </View>)}
          </AppCard>}
          {classes.error && <ErrorState message="Không tải được danh sách lớp phụ trách." onRetry={() => void classes.refetch()} />}
          {canExportSubject && <ExamExportPanel key={filters.subject_id} owner={owner} id={filters.subject_id} subject />}
        </>}
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 2, paddingTop: 6 }}>
          <Text style={{ color: colors.textPrimary, fontSize: 17, fontWeight: "800" }}>Đề thi của tôi</Text>
          {!!data?.items?.length && <Text style={{ color: colors.textMuted, fontSize: 12.5 }}>{data.items.length} đề trên trang này</Text>}
        </View>
        {query.error && <ErrorState message={examError(query.error)} onRetry={() => void query.refetch()} />}
      </View>}
      ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Chưa có đề thi" />}
      renderItem={({ item }) => <PressableCard accessibilityLabel={`Xem đề thi ${item.title ?? ""}`.trim()} disabled={item.exam_id == null}
        onPress={() => router.push({ pathname: "/question/exam-detail", params: { examId: String(item.exam_id) } })}>
        <ExamInfo exam={item} />
      </PressableCard>}
      ListFooterComponent={(page?.has_prev || page?.has_next) ? <View style={{ flexDirection: "row", gap: 10 }}>
        <AppButton title="Trang trước" variant="secondary" disabled={query.isFetching || !page.has_prev || page.before == null}
          onPress={() => { if (page.before != null) setFilters({ subject_id: filters.subject_id, before: page.before }); }} />
        <AppButton title="Trang sau" variant="secondary" disabled={query.isFetching || !page.has_next || page.after == null}
          onPress={() => { if (page.after != null) setFilters({ subject_id: filters.subject_id, after: page.after }); }} />
      </View> : undefined} />
    <BackToTopButton visible={top.show} onPress={top.scrollTop} bottom={18 + tab.space} />
  </SafeAreaView>;
}
