import { canDisplayCachedRead } from "@/api/cache-access";
import { TargetReactions } from "@/features/social/TargetReactions";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { routeId } from "@/features/questionbank/model";
import { useAppTheme } from "@/theme/useAppTheme";
import { practiceError } from "./service";
import { usePracticeOwner, usePracticeSession } from "./queries";
import PracticeQuestionCard from "./PracticeQuestionCard";
import { usePracticeState } from "./practice.store";

export default function PracticeSessionScreen() {
  const params = useLocalSearchParams<{ sessionId?: string | string[]; questionId?: string | string[] }>();
  const id = routeId(params.sessionId); const owner = usePracticeOwner();
  const query = usePracticeSession(id); const { colors: c, typography } = useAppTheme();
  const [position, setPosition] = useState(0);
  const [showList, setShowList] = useState(false);
  const practice = usePracticeState();
  const rows = query.data?.questions ?? [];
  const requestedQuestion = routeId(params.questionId);
  const focused = useRef<string | null>(null);
  useEffect(() => {
    const key = `${owner}:${id}:${requestedQuestion}`;
    if (focused.current === key || !rows.length) return;
    focused.current = key;
    const found = rows.findIndex(row => row.question_id === requestedQuestion);
    setPosition(found >= 0 ? found : 0);
  }, [owner, id, requestedQuestion, rows]);
  const index = Math.min(position, Math.max(0, rows.length - 1));
  const question = rows[index];
  return <ScreenContainer>
    {query.error && query.data && canDisplayCachedRead(query.error) && <Feedback tone="error" message={practiceError(query.error)} />}
  <View style={{ gap: 20 }}>
    <AppButton icon="refresh" title="Tải lại câu hỏi" variant="ghost" loading={query.isRefetching} disabled={id == null || query.isFetching} onPress={() => void query.refetch()} />
    {id == null ? <EmptyState title="ID phiên không hợp lệ" /> : query.isPending ? <LoadingState /> : query.error && (!query.data || !canDisplayCachedRead(query.error)) ? <ErrorState message={practiceError(query.error)} onRetry={() => void query.refetch()} /> : !rows.length ? <EmptyState title="Phiên chưa có câu hỏi để luyện tập" /> : <>
      <Text style={{ ...typography.heading, color: c.textPrimary }}>{query.data?.title ?? "Luyện tập theo phiên"}</Text>
      {requestedQuestion != null && !rows.some(row => row.question_id === requestedQuestion) && <Text style={{ color: c.textMuted }}>Câu hỏi được chọn không có trong dữ liệu phiên đã tải. Bạn có thể xem các câu hỏi còn lại.</Text>}
      {query.data && <TargetReactions key={id} target={{ type: "SESSION", id }} initial={{ my_reaction: query.data.my_reaction, total_count: query.data.react_count, reaction_counts: query.data.reaction_counts }} />}
      {query.data?.session_code && <Text selectable style={{ color: c.textMuted }}>{query.data.session_code}</Text>}
      {(query.data?.subject_code || query.data?.subject_name) && <Text style={{ color: c.textMuted }}>{[query.data.subject_code, query.data.subject_name].filter(Boolean).join(" · ")}</Text>}
      {query.data?.content && <Text style={{ color: c.textPrimary }}>{query.data.content}</Text>}
      <Text accessibilityLiveRegion="polite" style={{ color: c.textMuted }}>Câu {index + 1}/{rows.length}</Text>
      <AppButton title={showList ? "Ẩn danh sách câu hỏi" : "Danh sách câu hỏi"} variant="secondary" onPress={() => setShowList(!showList)} />
      {showList && <View style={{ gap: 8 }}>{rows.map((row, i) => {
        const stored = practice.owner === owner ? practice.answers[`${id}:${row.question_id}`] : undefined;
        const status = row.my_interaction?.answered === true || stored?.blocked === "answered" ? "Đã trả lời" : stored?.blocked === "uncertain" || row.my_interaction?.answered == null ? "Chưa xác định" : "Chưa trả lời";
        return <Pressable key={`${row.question_id ?? "missing"}:${i}`} accessibilityRole="button" accessibilityState={{ selected: i === index }}
          onPress={() => { setPosition(i); setShowList(false); }} style={{ minHeight: 48, padding: 14, borderRadius: 12, backgroundColor: i === index ? c.primarySoft : c.surfaceMuted }}>
          <Text style={{ color: c.textPrimary }}>Câu {i + 1} · {status}</Text>
        </Pressable>;
      })}</View>}
      <View style={{ flexDirection: "row", gap: 12 }}>
        <AppButton icon="book" title="Câu trước" variant="secondary" disabled={index === 0} onPress={() => setPosition(index - 1)} />
        <AppButton title="Câu tiếp" variant="secondary" disabled={index + 1 >= rows.length} onPress={() => setPosition(index + 1)} />
      </View>
      {owner && question && <PracticeQuestionCard key={`${owner}:${id}:${question.question_id ?? index}`} owner={owner} sessionId={id!} question={question} />}
    </>}
    <AppButton title="Chọn phiên khác" variant="ghost" onPress={() => router.replace("/question/practice")} />
  </View></ScreenContainer>;
}
