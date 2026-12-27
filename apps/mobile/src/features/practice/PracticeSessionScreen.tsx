import { Confetti } from "@/components/Confetti";
import { canDisplayCachedRead } from "@/api/cache-access";
import { TargetReactions } from "@/features/social/TargetReactions";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { showToast } from "@/components/Toast";
import { haptics } from "@/utils/haptics";
import { useLocalSearchParams } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon } from "@/components/design";
import { routeId } from "@/features/questionbank/model";
import { useAppTheme } from "@/theme/useAppTheme";
import { practiceError } from "./service";
import { submitPracticeSet, usePracticeOwner, usePracticeSession, type SetSubmission } from "./queries";
import { MemoPracticeQuestionCard as PracticeQuestionCard } from "./PracticeQuestionCard";
import { usePracticeState, type AnswerState } from "./practice.store";
import { visibleResult, type PracticeQuestion } from "./model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { PinnedStem, pinnedStemIndex } from "./PinnedStem";

/** todo: nothing picked yet · picked: a draft answer waiting for "Nộp bài" · done/correct/wrong: submitted. */
export type QuestionProgress = "done" | "correct" | "wrong" | "picked" | "todo" | "unknown";
const SUBMITTED: QuestionProgress[] = ["done", "correct", "wrong"];
export const isSubmitted = (s: QuestionProgress) => SUBMITTED.includes(s);

/** Index of the next question still to answer after `from`, wrapping around; -1 when none is left. */
export function nextTodo(statuses: QuestionProgress[], from: number) {
  for (let step = 1; step <= statuses.length; step++) {
    const i = (from + step) % statuses.length;
    if ((statuses[i] === "todo" || statuses[i] === "picked") && i !== from) return i;
  }
  return -1;
}

/** Which question is under the reading line, given each card's top offset in the scroll content. */
export function questionAt(tops: number[], y: number) {
  let found = 0;
  tops.forEach((top, i) => { if (top <= y) found = i; });
  return found;
}

const DOT = 34, DOT_GAP = 8;
const FIRST_BATCH = 6, NEXT_BATCH = 6;
const NO_ANSWERS: Record<string, AnswerState> = {};
const NO_ROWS: PracticeQuestion[] = [];

export default function PracticeSessionScreen() {
  const params = useLocalSearchParams<{ sessionId?: string | string[]; questionId?: string | string[] }>();
  const id = routeId(params.sessionId); const owner = usePracticeOwner();
  const query = usePracticeSession(id); const { colors: c } = useAppTheme();
  const [current, setCurrent] = useState(0);
  const [showIntro, setShowIntro] = useState(false);
  const [submitting, setSubmitting] = useState<{ done: number; total: number } | null>(null);
  const answers = usePracticeState(s => s.owner === owner ? s.answers : NO_ANSWERS);
  const markAnswered = usePracticeState(s => s.markAnswered);
  const rows: PracticeQuestion[] = query.data?.questions ?? NO_ROWS;
  const requestedQuestion = routeId(params.questionId);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const listY = useRef(0);
  const tops = useRef<number[]>([]);
  const heights = useRef<number[]>([]);
  const stems = useRef<number[]>([]);
  const [pinned, setPinned] = useState<number | null>(null);
  const [stemOpen, setStemOpen] = useState(false);
  const focused = useRef<string | null>(null);

  const stored = (row: PracticeQuestion) => answers[`${id}:${row.question_id}`];
  // Long sets appear a few cards at a time, so the first questions show at once instead of after every card is built.
  const [shown, setShown] = useState(FIRST_BATCH);
  const jumpTo = useRef(0);
  useEffect(() => { setShown(FIRST_BATCH); }, [id]);
  useEffect(() => {
    if (shown >= rows.length) return;
    const t = setTimeout(() => setShown(n => Math.min(rows.length, n + NEXT_BATCH)), 30);
    return () => clearTimeout(t);
  }, [shown, rows.length]);
  // Questions the server already counts as answered are locked in one store update.
  useEffect(() => {
    if (!owner || id == null) return;
    const keys = rows.flatMap(row => row.my_interaction?.answered === true && row.question_id != null ? [`${id}:${row.question_id}`] : []);
    if (keys.length) markAnswered(owner, keys);
  }, [owner, id, rows, markAnswered]);
  const statuses: QuestionProgress[] = rows.map(row => {
    const a = stored(row);
    if (row.my_interaction?.answered === true || a?.blocked === "answered") {
      const verdict = visibleResult(row, a?.version === row.updated_at ? a?.result : undefined)?.is_correct;
      return verdict === true ? "correct" : verdict === false ? "wrong" : "done";
    }
    if (a?.blocked === "uncertain" || row.my_interaction?.answered == null) return "unknown";
    return a && a.version === row.updated_at && a.selected.length && !a.blocked ? "picked" : "todo";
  });
  const done = statuses.filter(isSubmitted).length;
  const right = statuses.filter(s => s === "correct").length;
  const wrong = statuses.filter(s => s === "wrong").length;
  const picked = statuses.filter(s => s === "picked").length;
  const empty = statuses.filter(s => s === "todo").length;
  const finished = rows.length > 0 && done === rows.length;
  const canSubmit = picked > 0 && !submitting;

  /** Scrolls to a card as soon as it has been laid out; a newer tap cancels an older wait. */
  const scrollToCard = (i: number, ticket = ++jumpTo.current, tries = 0) => {
    if (ticket !== jumpTo.current) return;
    const top = tops.current[i];
    if (top == null) { if (tries < 40) setTimeout(() => scrollToCard(i, ticket, tries + 1), 50); return; }
    scroll.current?.scrollTo({ y: Math.max(0, listY.current + top + 8), animated: true });
    // Cards above may still settle (long text folding); land on the card again once they have.
    if (tries === 0) setTimeout(() => { if (ticket === jumpTo.current && tops.current[i] !== top) scrollToCard(i, ticket, 1); }, 400);
  };
  /** Every question lives in one scroll; the number strip jumps straight to a card. */
  const jump = (i: number) => {
    if (i < 0 || i >= rows.length) return;
    haptics.select(); setCurrent(i);
    // A card that is not built yet gets built first; the scroll waits until its position is known.
    if (i >= shown) setShown(rows.length);
    scrollToCard(i);
  };
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    const at = questionAt(tops.current.map(t => t + listY.current), y + 160);
    if (at !== current) setCurrent(at);
    const cards = rows.map((_, i) => tops.current[i] == null || heights.current[i] == null || stems.current[i] == null ? undefined
      : { top: listY.current + tops.current[i]!, height: heights.current[i]!, stemBottom: stems.current[i]! });
    const next = pinnedStemIndex(cards, y);
    if (next !== pinned) { setPinned(next); setStemOpen(false); }
  };
  useEffect(() => { strip.current?.scrollTo({ x: Math.max(0, current * (DOT + DOT_GAP) - 120), animated: true }); }, [current]);
  // A link to one question (e.g. from a notification) lands on that card once the layout is known.
  useEffect(() => {
    const key = `${owner}:${id}:${requestedQuestion}`;
    if (requestedQuestion == null || focused.current === key || !rows.length) return;
    focused.current = key;
    const found = rows.findIndex(row => row.question_id === requestedQuestion);
    if (found > 0) setTimeout(() => jump(found), 350);
  }, [owner, id, requestedQuestion, rows]);

  const submitAll = async () => {
    if (!owner || id == null || owner !== questionBankScope()) return;
    const items: SetSubmission[] = rows.flatMap((row, i) => statuses[i] === "picked" ? [{ question: row, selected: stored(row)!.selected }] : []);
    if (!items.length) return;
    setSubmitting({ done: 0, total: items.length });
    const out = await submitPracticeSet(owner, id, items, n => setSubmitting({ done: n, total: items.length }));
    setSubmitting(null);
    if (out.failed) { haptics.warning(); showToast(`Đã nộp ${out.sent}/${items.length} câu. ${out.failed} câu chưa nộp được, bấm Nộp bài để thử lại.`, "error", "warning"); }
    else { haptics.success(); showToast(`Đã nộp bài · đúng ${out.correct}/${out.sent} câu`, "success", "trophy"); }
    setCurrent(0); scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const confirmSubmit = () => {
    if (!canSubmit) return;
    const notice = empty > 0 ? `Còn ${empty} câu chưa chọn đáp án, các câu này sẽ không được nộp.\n\n` : "";
    Alert.alert("Nộp bài?", `${notice}Bạn sẽ nộp ${picked} câu. Sau khi nộp không thể đổi đáp án.`, [
      { text: "Xem lại", style: "cancel" },
      ...(empty > 0 ? [{ text: "Đến câu chưa làm", onPress: () => jump(statuses.findIndex(st => st === "todo")) }] : []),
      { text: "Nộp bài", style: "default" as const, onPress: () => void submitAll() },
    ]);
  };

  const dotStyle = (status: QuestionProgress, active: boolean) => {
    const filled = isSubmitted(status);
    return {
      bg: status === "correct" ? c.success : status === "wrong" ? c.danger : status === "done" ? c.primaryDark : status === "picked" ? c.primarySoft : c.surfaceMuted,
      fg: filled ? c.onHero : status === "picked" ? c.primaryDark : c.textPrimary,
      border: active ? (filled ? c.accent : c.primaryDark) : status === "picked" ? c.primaryDark : "transparent",
    };
  };

  const bottomBar = rows.length > 0 && owner ? <View style={{ gap: 10, paddingTop: 10, paddingBottom: 12, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.divider }}>
    <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: DOT_GAP, paddingHorizontal: 16, paddingVertical: 2 }}>
      {rows.map((row, i) => {
        const status = statuses[i] ?? "unknown"; const active = i === current; const d = dotStyle(status, active);
        return <Pressable key={`${row.question_id ?? "missing"}:${i}`} accessibilityRole="button" accessibilityState={{ selected: active }}
          accessibilityLabel={`Đến câu ${i + 1}, ${{ correct: "đúng", wrong: "sai", done: "đã nộp", picked: "đã chọn, chưa nộp", todo: "chưa chọn", unknown: "chưa xác định" }[status]}`} onPress={() => jump(i)}
          style={({ pressed }) => ({ width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: "center", justifyContent: "center", backgroundColor: d.bg,
            borderWidth: active ? 2 : status === "picked" ? 1 : 0, borderColor: d.border, transform: [{ scale: active ? 1.08 : pressed ? 0.94 : 1 }] })}>
          <Text style={{ color: d.fg, fontSize: 13, fontWeight: active ? "800" : "600" }}>{status === "unknown" ? "?" : i + 1}</Text>
        </Pressable>;
      })}
    </ScrollView>
    {!finished && <View style={{ paddingHorizontal: 16 }}>
      <AppButton requiresNetwork icon="send" title={submitting ? `Đang nộp ${submitting.done}/${submitting.total}…` : picked ? `Nộp bài · ${picked}/${rows.length - done} câu đã chọn` : "Chọn đáp án để nộp bài"}
        loading={!!submitting} disabled={!canSubmit} onPress={confirmSubmit} />
    </View>}
  </View> : null;

  const pinnedRow = pinned != null ? rows[pinned] : undefined;
  const pinnedBar = pinnedRow?.content && pinned != null ? <PinnedStem number={pinned + 1} content={pinnedRow.content}
    selected={statuses[pinned] === "picked" ? stored(pinnedRow)?.selected ?? [] : []} expanded={stemOpen} onToggle={() => { haptics.tap(); setStemOpen(v => !v); }} /> : null;
  const percent = rows.length ? Math.round((right / rows.length) * 100) : 0;
  return <ScreenContainer backToTop={false} scrollRef={scroll} overlay={<>{pinnedBar}{bottomBar}</>} onScroll={rows.length ? onScroll : undefined}
    refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => { if (id != null) void query.refetch(); }} tintColor={c.primaryDark} />}>
    {query.error && query.data && canDisplayCachedRead(query.error) && <Feedback tone="error" message={practiceError(query.error)} />}
    {id == null ? <EmptyState title="Không mở được bộ câu hỏi" description="Đường dẫn không hợp lệ. Hãy chọn lại từ Kho luyện tập." />
      : query.isPending ? <LoadingState message="Đang tải bộ câu hỏi…" />
      : query.error && (!query.data || !canDisplayCachedRead(query.error)) ? <ErrorState message={practiceError(query.error)} onRetry={() => void query.refetch()} />
      : !rows.length ? <EmptyState title="Bộ này chưa có câu hỏi" description="Kéo xuống để tải lại, hoặc chọn bộ khác." />
      : <View style={{ gap: 20 }}>
        <View style={{ gap: 8 }}>
          {(query.data?.subject_code || query.data?.subject_name) && <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: c.primarySoft, maxWidth: "100%" }}>
            <Icon name="book" size={12} color={c.primaryDark} />
            <Text numberOfLines={1} style={{ flexShrink: 1, color: c.primaryDark, fontSize: 12, fontWeight: "600" }}>{[query.data.subject_code, query.data.subject_name].filter(Boolean).join(" · ")}</Text>
          </View>}
          <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 24, lineHeight: 30, fontWeight: "800", letterSpacing: -0.4 }}>{query.data?.title ?? "Luyện tập theo bộ"}</Text>
          {query.data?.content && <Pressable accessibilityRole="button" accessibilityState={{ expanded: showIntro }} accessibilityLabel={showIntro ? "Thu gọn mô tả" : "Xem đầy đủ mô tả"} onPress={() => setShowIntro(v => !v)}>
            <Text numberOfLines={showIntro ? undefined : 2} style={{ color: c.textMuted, fontSize: 14, lineHeight: 21 }}>{query.data.content}</Text>
          </Pressable>}
        </View>

        {finished ? <View style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 18, borderRadius: 24, backgroundColor: c.hero }}>
          <Confetti burstKey={rows.length} />
          <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", borderWidth: 4, borderColor: right === rows.length ? "#E9C46A" : "rgba(255,255,255,0.3)" }}>
            <Text style={{ color: c.onHero, fontSize: 18, fontWeight: "800" }}>{percent}%</Text>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: c.onHero, fontSize: 17, fontWeight: "800" }}>Đúng {right}/{rows.length} câu</Text>
            <Text style={{ color: c.heroMuted, fontSize: 12, lineHeight: 17 }}>{wrong ? "Câu sai tô đỏ, đáp án đúng tô xanh." : "Xuất sắc! Chọn bộ khác để luyện tiếp."}</Text>
            {wrong > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Xem câu sai đầu tiên" onPress={() => jump(statuses.findIndex(st => st === "wrong"))}
              style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: 6, paddingHorizontal: 12, height: 30, borderRadius: 15, justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)", opacity: pressed ? 0.7 : 1 })}>
              <Text style={{ color: c.onHero, fontSize: 12, fontWeight: "700" }}>Xem câu sai ›</Text>
            </Pressable>}
          </View>
        </View>
        : <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
            <Text style={{ color: c.textPrimary, fontSize: 14, fontWeight: "700" }}>{rows.length} câu hỏi</Text>
            <Text style={{ color: c.textMuted, fontSize: 13 }}>{done > 0 ? <><Text style={{ color: c.success, fontWeight: "700" }}>{right} đúng</Text>{" · "}<Text style={{ color: c.danger, fontWeight: "700" }}>{wrong} sai</Text>{" · "}</> : null}<Text style={{ color: c.primaryDark, fontWeight: "700" }}>{done + picked}</Text>/{rows.length} đã làm</Text>
          </View>
          <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: rows.length, now: done + picked }} style={{ flexDirection: "row", height: 8, borderRadius: 4, backgroundColor: c.surfaceMuted, overflow: "hidden" }}>
            <View style={{ width: `${(right / rows.length) * 100}%`, height: "100%", backgroundColor: c.success }} />
            <View style={{ width: `${(wrong / rows.length) * 100}%`, height: "100%", backgroundColor: c.danger }} />
            <View style={{ width: `${((done - right - wrong) / rows.length) * 100}%`, height: "100%", backgroundColor: c.primaryDark }} />
            <View style={{ width: `${(picked / rows.length) * 100}%`, height: "100%", backgroundColor: c.primary }} />
          </View>
        </View>}

        {requestedQuestion != null && !rows.some(row => row.question_id === requestedQuestion) && <Feedback tone="info" message="Câu hỏi bạn mở không còn trong bộ này. Bạn vẫn có thể làm các câu còn lại." />}
        <View onLayout={event => { listY.current = event.nativeEvent.layout.y; }} style={{ gap: 20 }}>
          {owner && rows.slice(0, shown).map((row, i) => <View key={`${owner}:${id}:${row.question_id ?? i}`} onLayout={event => { tops.current[i] = event.nativeEvent.layout.y; heights.current[i] = event.nativeEvent.layout.height; }}>
            <PracticeQuestionCard owner={owner} sessionId={id!} question={row} number={i + 1} locked={!!submitting} onStemLayout={bottom => { stems.current[i] = bottom; }} />
          </View>)}
        </View>
        {shown < rows.length && <ActivityIndicator accessibilityLabel={`Đang hiện thêm câu hỏi, ${shown}/${rows.length}`} color={c.primaryDark} style={{ paddingVertical: 12 }} />}
        {query.data && <View style={{ gap: 8, padding: 16, borderRadius: 20, backgroundColor: c.surface, alignItems: "center" }}>
          <Text style={{ color: c.textMuted, fontSize: 13, fontWeight: "600" }}>Bạn thấy bộ câu hỏi này thế nào?</Text>
          <TargetReactions key={id} target={{ type: "SESSION", id }} initial={{ my_reaction: query.data.my_reaction, total_count: query.data.react_count, reaction_counts: query.data.reaction_counts }} />
        </View>}
      </View>}
  </ScreenContainer>;
}
