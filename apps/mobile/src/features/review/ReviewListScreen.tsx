import { useState } from "react";
import { RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { ProposalHeading } from "@/features/questionbank/ProposalHeading";
import { SubmissionStatus } from "@/features/questionbank/submissions.components";
import { useTeachingClasses } from "@/features/questionbank/teaching-classes.queries";
import { errorMessage } from "@/utils/errors";
import { useReviewable, useReviewer } from "./queries";
import type { ReviewFilters } from "./model";

export default function ReviewListScreen() {
  const { owner, allowed } = useReviewer();
  return allowed ? <ReviewList key={owner} />
    : <ScreenContainer><Feedback tone="info" message="Xét duyệt chỉ dành cho giảng viên." /></ScreenContainer>;
}

function ReviewList() {
  const { colors } = useAppTheme();
  const [search, setSearch] = useState("");
  const [course, setCourse] = useState<number>();
  const [sort, setSort] = useState<ReviewFilters["sort_by"]>("created_at");
  const [showClasses, setShowClasses] = useState(false);
  const q = useDebouncedSearch(search);
  const classes = useTeachingClasses({ kind: "mine", includeHistory: true }, showClasses || course != null);
  const choices = canDisplayCachedRead(classes.error) ? classes.data ?? [] : [];
  const selected = choices.find(c => c.course_class_id === course);
  const filters = { q: q || undefined, course_class_id: course, sort_by: sort };
  const filterKey = JSON.stringify(filters);
  const [page, setPage] = useState<{ filters: string; cursor: Pick<ReviewFilters, "before" | "after"> }>();
  const cursor = page?.filters === filterKey ? page.cursor : undefined;
  const query = useReviewable({ ...filters, ...cursor });
  const data = canDisplayCachedRead(query.error) ? query.data : undefined;
  const pagination = data?.pagination;
  function selectCourse(value?: number) { setCourse(value); setPage(undefined); setShowClasses(false); }
  return <ScreenContainer refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}>
    <ProposalHeading title="Xét duyệt câu hỏi" description="Các phiên thuộc lớp học phần bạn phụ trách." icon="check" />
    <AppTextInput label="Tìm tiêu đề, mã phiên, môn, lớp, học kỳ hoặc ID phiên" value={search} returnKeyType="search"
      onChangeText={value => { setSearch(value); setPage(undefined); }} />
    <AppButton title={course == null ? "Tất cả lớp phụ trách" : selected?.class_code ?? `Lớp #${course}`}
      variant="secondary" onPress={() => setShowClasses(!showClasses)} />
    {showClasses && <View style={{ gap: 8 }}>
      {course != null && <AppButton title="Tất cả lớp phụ trách" variant="ghost" onPress={() => selectCourse()} />}
      {classes.error ? <ErrorState message={errorMessage(classes.error)} onRetry={() => void classes.refetch()} />
        : classes.isPending ? <LoadingState /> : !choices.length ? <EmptyState title="Chưa có lớp phụ trách" />
        : choices.map((c, i) => <AppButton key={c.course_class_id ?? i} compact variant="ghost" selected={course === c.course_class_id}
          title={[c.class_code, c.subject_name, c.semester_name].filter(Boolean).join(" · ") || `Lớp #${c.course_class_id}`}
          disabled={c.course_class_id == null} onPress={() => selectCourse(c.course_class_id!)} />)}
    </View>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {([["created_at","Mới nhất"], ["title","Tiêu đề A–Z"]] as const).map(([value,title]) =>
        <AppButton key={value} title={title} selected={sort === value} compact variant="secondary"
          onPress={() => { setSort(value); setPage(undefined); }} />)}
    </View>
    {query.error && <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />}
    {query.isPending ? <LoadingState /> : !query.error && !data?.items?.length && <EmptyState title="Không có phiên cần duyệt" />}
    {data?.items?.map((item, i) => <AppCard key={item.session_id ?? i}>
      <SubmissionStatus status={item.status} />
      <Text style={{ color: colors.textPrimary, fontSize: 19, fontWeight: "600" }}>{item.title ?? "Phiên chưa có tiêu đề"}</Text>
      {item.author?.full_name && <Text style={{ color: colors.textMuted }}>Tác giả · {item.author.full_name}</Text>}
      <Text style={{ color: colors.textMuted }}>{[item.subject_code, item.topic, item.class_code, item.semester_name].filter(Boolean).join(" · ")}</Text>
      <AppButton icon="search" title="Mở để xét duyệt" disabled={item.session_id == null}
        onPress={() => router.push({ pathname: "/question/review-detail", params: { sessionId: String(item.session_id) } })} />
    </AppCard>)}
    <View style={{ flexDirection: "row", gap: 8 }}>
      {pagination?.has_prev && pagination.before != null && <AppButton title="Trang trước" variant="secondary" disabled={query.isFetching}
        onPress={() => setPage({ filters: filterKey, cursor: { before: pagination.before! } })} />}
      {pagination?.has_next && pagination.after != null && <AppButton title="Trang sau" variant="secondary" disabled={query.isFetching}
        onPress={() => setPage({ filters: filterKey, cursor: { after: pagination.after! } })} />}
      {cursor && !data?.items?.length && !query.isPending && <AppButton title="Về trang đầu" variant="ghost" onPress={() => setPage(undefined)} />}
    </View>
  </ScreenContainer>;
}
