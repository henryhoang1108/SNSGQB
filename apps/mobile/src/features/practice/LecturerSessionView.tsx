import { useState } from "react";
import { RefreshControl, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { ExpandableText } from "@/components/ExpandableText";
import { ZoomImage } from "@/components/ZoomImage";
import { routeId } from "@/features/questionbank/model";
import { useAppTheme } from "@/theme/useAppTheme";
import QuestionInsights from "./QuestionInsights";
import { usePracticeSession } from "./queries";
import { practiceError } from "./service";
import type { PracticeQuestion } from "./model";

/**
 * A lecturer opening a question set from search, the feed or a notification: read the questions and
 * their statistics and ratings, without answering (answers would count toward stats and points).
 * Correct answers stay hidden by the server until answered, so the review screen is offered for them.
 */
export function LecturerSessionView() {
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const id = routeId(params.sessionId);
  const query = usePracticeSession(id);
  const { colors: c, typography } = useAppTheme();
  const data = query.data;
  const questions = data?.questions ?? [];
  const openReview = () => id != null && router.push({ pathname: "/question/review-detail", params: { sessionId: String(id) } });
  if (id == null) return <ScreenContainer><EmptyState title="Không tìm thấy bộ câu hỏi" /></ScreenContainer>;
  return <ScreenContainer refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}>
    <View style={{ gap: 4 }}>
      <Text accessibilityRole="header" style={{ ...typography.title, color: c.textPrimary }}>{data?.title || "Bộ câu hỏi"}</Text>
      <Text style={{ color: c.textMuted, fontSize: 13 }}>{[data?.subject_name || data?.subject_code, data?.session_code, questions.length ? `${questions.length} câu` : null].filter(Boolean).join(" · ")}</Text>
    </View>
    <Feedback tone="info" message="Chế độ xem dành cho giảng viên: xem đề, thống kê và đánh giá của sinh viên, không làm bài. Đáp án đúng và lời giải xem ở màn Xét duyệt của lớp bạn phụ trách." />
    <AppButton icon="check" title="Mở trong Xét duyệt" variant="secondary" onPress={openReview} />
    {query.isPending && <LoadingState message="Đang tải bộ câu hỏi…" />}
    {query.error && <ErrorState message={practiceError(query.error)} onRetry={() => void query.refetch()} />}
    {(!query.error || canDisplayCachedRead(query.error)) && !query.isPending && !questions.length && <EmptyState title="Bộ câu hỏi chưa có câu nào" />}
    {(!query.error || canDisplayCachedRead(query.error)) && questions.map((question, index) => <QuestionView key={question.question_id ?? index} question={question} index={index} />)}
  </ScreenContainer>;
}

function QuestionView({ question, index }: { question: PracticeQuestion; index: number }) {
  const { colors: c } = useAppTheme();
  const [open, setOpen] = useState(false);
  const images = question.image_urls ?? [];
  return <AppCard style={{ gap: 10 }}>
    <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700" }}>CÂU {index + 1}{question.rating_count ? ` · ${question.rating_count} đánh giá` : ""}</Text>
    <ExpandableText text={question.content ?? ""} style={{ color: c.textPrimary, fontSize: 15, lineHeight: 22 }} />
    {!!images.length && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {images.map((uri, i) => <View key={i} style={{ flexGrow: 1, flexBasis: images.length > 1 ? "45%" : "100%" }}><ZoomImage uri={uri} height={images.length > 1 ? 120 : 180} label={`Ảnh minh họa câu ${index + 1}`} /></View>)}
    </View>}
    {(question.options ?? []).map((option, i) => <View key={option.key ?? i} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start", padding: 10, borderRadius: 14, backgroundColor: c.surfaceMuted }}>
      <Text style={{ color: c.primaryDark, fontWeight: "800", minWidth: 18 }}>{option.key ?? String.fromCharCode(65 + i)}</Text>
      <View style={{ flex: 1, gap: 6 }}>
        {!!option.text && <Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20 }}>{option.text}</Text>}
        {!!option.media_url && <ZoomImage uri={option.media_url} height={110} label={`Ảnh phương án ${option.key ?? i + 1}`} />}
      </View>
    </View>)}
    <AppButton compact icon="medal" title={open ? "Ẩn thống kê và đánh giá" : "Thống kê và đánh giá"} variant="ghost" onPress={() => setOpen(!open)} />
    {open && <QuestionInsights questionId={question.question_id ?? null} />}
  </AppCard>;
}
