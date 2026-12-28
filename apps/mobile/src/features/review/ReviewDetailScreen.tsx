import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useIsFocused, useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useAppTheme } from "@/theme/useAppTheme";
import { CommentsButton } from "@/features/social/CommentsButton";
import { TargetReactions } from "@/features/social/TargetReactions";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { ReviewProgress, SubmissionQuestions, SubmissionStatus } from "@/features/questionbank/submissions.components";
import { questionStatusLabels, rejectionLabels, type QuestionStatus } from "@/features/questionbank/submissions.model";
import { useStickyQuestions } from "@/components/StickyQuestionHeader";
import { errorMessage } from "@/utils/errors";
import { useReview, useReviewer, useReviewWrite } from "./queries";
import { canRetryCheck, questionWarnings, type ReviewAction, type ReviewQuestion } from "./model";
import { ReviewHistory, ReviewWarnings } from "./ReviewEvidence";
import { ReviewQuestionEditor } from "./ReviewQuestionEditor";
import { AiRefinementSheet } from "./AiRefinementSheet";

const { AUTO_REJECTED_ON_COMPLETION: _auto, ...reasons } = rejectionLabels;
const checkStatus = { PENDING: "Đang kiểm tra trùng lặp…", RETRY: "Sẽ kiểm tra trùng lặp lại", COMPLETE: "Không thấy câu trùng", NEEDS_REVIEW: "Có thể trùng, bạn xem các câu dưới đây" };

export default function ReviewDetailScreen() {
  const id = routeId(useLocalSearchParams<{ sessionId?: string }>().sessionId);
  const { owner, allowed } = useReviewer();
  if (!owner || !allowed) return <ScreenContainer><Feedback tone="info" message="Chỉ giảng viên được xét duyệt." /></ScreenContainer>;
  if (id == null) return <ScreenContainer><EmptyState title="Mã đề xuất không hợp lệ" /></ScreenContainer>;
  return <ReviewSession key={`${owner}:${id}`} owner={owner} id={id} />;
}

function ReviewSession({ owner, id }: { owner: string; id: number }) {
  const query = useReview(id);
  const mutation = useReviewWrite();
  const { colors } = useAppTheme();
  const focused = useIsFocused();
  const [editing, setEditing] = useState<number>();
  const [refining, setRefining] = useState<{ id: number; number: number; original: ReviewQuestion }>();
  const [selection, setSelection] = useState<number[] | null>(null);
  const [reason, setReason] = useState("");
  const [code, setCode] = useState<keyof typeof reasons>("OTHER");
  const [statusFilter, setStatusFilter] = useState<QuestionStatus>();
  const [rejecting, setRejecting] = useState<number>();
  const [mode, setMode] = useState<"list" | "focus">("list");
  const [cursor, setCursor] = useState(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { if (mode === "focus") scrollRef.current?.scrollTo({ y: 0, animated: true }); }, [cursor, mode]);
  const data = canDisplayCachedRead(query.error) && canDisplayCachedRead(mutation.error) ? query.data : undefined;
  const closed = data?.session_status === "RESOLVED";
  const locked = !data || closed || query.isFetching || !!query.error || mutation.isPending;
  const sticky = useStickyQuestions(data?.items.length ?? 0);
  const canShowRefinement = focused && !closed && refining != null &&
    data?.items.some(item => item.question_id === refining.id);
  useEffect(() => {
    if (!canShowRefinement) setRefining(undefined);
  }, [canShowRefinement]);
  const nextPending = (from: number) => {
    const items = data?.items ?? [];
    for (let step = 1; step < items.length; step++) {
      const at = (from + step) % items.length;
      if ((items[at]?.status ?? "PENDING") === "PENDING") return at;
    }
    return Math.min(from + 1, items.length - 1);
  };
  function act(action: ReviewAction) {
    if (owner !== questionBankScope() || locked) return;
    const from = cursor;
    mutation.mutate({ owner, sessionId: id, action }, { onSuccess: () => {
      setEditing(undefined); setSelection(null);
      if (mode === "focus" && (action.kind === "approve" || action.kind === "reject")) setCursor(nextPending(from));
      if (action.kind === "reject") { setRejecting(undefined); setReason(""); setCode("OTHER"); }
    } });
  }
  const rejectBody = (ids: number[]) => ({ kind: "reject" as const, body: {
    question_ids: ids, rejection_code: code, ...(reason.trim() && { reason: reason.trim() }) } });
  const rejectFields = <>
    <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "600" }}>Lý do từ chối</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {(Object.keys(reasons) as (keyof typeof reasons)[]).map(value => <AppButton key={value} title={reasons[value]} compact
        variant="secondary" selected={code === value} disabled={locked} onPress={() => setCode(value)} />)}
    </View>
    <AppTextInput label="Phản hồi (tối đa 1000 ký tự)" placeholder="Góp ý để người gửi sửa lại…" multiline maxLength={1000} value={reason} editable={!locked} onChangeText={setReason} />
  </>;
  function reject(ids: number[]) {
    Alert.alert("Từ chối câu hỏi?", reason || `Ghi quyết định từ chối cho ${ids.length} câu đã chọn.`, [
      { text: "Hủy", style: "cancel" }, { text: "Từ chối", onPress: () => act({ kind: "reject", body: {
        question_ids: ids, rejection_code: code, ...(reason.trim() && { reason: reason.trim() }) } }) },
    ]);
  }
  async function refresh() {
    const result = await query.refetch();
    if (result.isSuccess) mutation.reset();
  }
  const focusItem = mode === "focus" && !closed && data ? data.items[Math.min(cursor, data.items.length - 1)] : undefined;
  const focusId = focusItem?.question_id;
  const focusIdx = Math.min(cursor, (data?.items.length ?? 1) - 1);
  const bar = focusItem && focusId != null ? <View style={{ position: "absolute", left: 12, right: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}>
    <AppButton compact iconOnly icon="chevronLeft" title="Câu trước" variant="ghost" disabled={focusIdx === 0 || editing != null || rejecting != null} onPress={() => setCursor(focusIdx - 1)} />
    <View style={{ flex: 1 }}><AppButton compact icon="close" title="Từ chối" variant="secondary" disabled={locked || editing != null || rejecting != null}
      onPress={() => { setReason(""); setCode("OTHER"); setRejecting(focusId); }} /></View>
    <View style={{ flex: 1.2 }}><AppButton requiresNetwork compact icon="check" title={focusItem.status === "APPROVED" ? "Đã duyệt" : "Duyệt"} accessibilityLabel={`Duyệt câu ${focusIdx + 1} và sang câu tiếp`} disabled={locked || editing != null || rejecting != null || focusItem.status === "APPROVED"}
      onPress={() => act({ kind: "approve", questionIds: [focusId] })} /></View>
    <AppButton compact iconOnly icon="chevron" title="Câu sau" variant="ghost" disabled={focusIdx >= (data?.items.length ?? 1) - 1 || editing != null || rejecting != null} onPress={() => setCursor(focusIdx + 1)} />
  </View> : null;
  return <ScreenContainer scrollRef={scrollRef} onScroll={mode === "focus" ? undefined : sticky.onScroll} overlay={<>{mode === "focus" ? null : sticky.overlay}{bar}</>} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void refresh()} />}>
    {query.error && <ErrorState message={errorMessage(query.error)} onRetry={() => void refresh()} />}
    {mutation.error && <ErrorState message={errorMessage(mutation.error)} onRetry={() => void refresh()} />}
    {query.isPending && <LoadingState />}
    {data && <>
      <SubmissionStatus status={data.session_status} />
      {data.quality_warning && <Feedback tone="info" message={data.quality_warning} />}
      {closed && <Feedback tone="info" message="Đề xuất đã chốt kết quả xét duyệt." />}
      <View style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 4, marginVertical: -6 }}>
        <TargetReactions target={{ type: "SESSION", id }} initial={{ my_reaction: data.my_reaction, total_count: data.react_count, reaction_counts: data.reaction_counts }} compact />
        <CommentsButton type="SESSION" id={id} title="Bình luận đề xuất" iconOnly />
      </View>
      {!closed && data.items.length > 1 && <AppButton title={selection ? "Hủy chọn nhiều câu" : "Chọn nhiều câu"} compact
        variant="secondary" disabled={locked || editing != null} onPress={() => setSelection(selection ? null : [])} />}
      {!closed && data.items.some(q => q.duplicate_check_status && q.duplicate_check_status !== "COMPLETE") &&
        <AppButton title="Cập nhật kết quả dò trùng" variant="secondary" compact disabled={query.isFetching || mutation.isPending}
          onPress={() => void refresh()} />}
      <ReviewProgress questions={data.items} filter={statusFilter} onFilter={setStatusFilter} />
      {!data.items.length && <EmptyState title="Đề xuất chưa có câu hỏi" />}
      {statusFilter && data.items.length > 0 && !data.items.some(q => q.status === statusFilter) && <EmptyState title={`Không có câu ${questionStatusLabels[statusFilter].toLowerCase()}`} />}
      {!closed && data.items.length > 1 && <View accessibilityRole="radiogroup" accessibilityLabel="Cách duyệt" style={{ flexDirection: "row", padding: 4, borderRadius: 16, backgroundColor: colors.surfaceMuted }}>
        {([["focus", "Duyệt từng câu", "target"], ["list", "Xem tất cả", "book"]] as const).map(([value, label, icon]) => <View key={value} style={{ flex: 1 }}>
          <AppButton compact icon={icon} title={label} variant={mode === value ? "primary" : "ghost"} selected={mode === value} disabled={editing != null || rejecting != null || selection != null}
            onPress={() => { setMode(value); if (value === "focus") setCursor(c => (data.items[c]?.status ?? "PENDING") === "PENDING" ? c : nextPending(c - 1 < 0 ? data.items.length - 1 : c - 1)); }} />
        </View>)}
      </View>}
      {mode === "focus" && !closed && data.items.length > 0 ? <FocusHeader items={data.items} cursor={Math.min(cursor, data.items.length - 1)} onJump={setCursor} disabled={editing != null || rejecting != null} />
        : null}
      {(mode === "focus" && !closed ? [data.items[Math.min(cursor, data.items.length - 1)]].filter(Boolean).map(q => [q!, Math.min(cursor, data.items.length - 1)] as const) : data.items.map((q, index) => [q, index] as const)).map(([q, index]) => {
        const focusMode = mode === "focus" && !closed;
        const questionId = q.question_id;
        const warnings = questionWarnings(data.duplicate_warnings, q, index);
        const isEditing = !closed && questionId != null && editing === questionId;
        // Keep the question being edited visible even if its status no longer matches the filter.
        if (!focusMode && statusFilter && q.status !== statusFilter && !isEditing) return null;
        return <View key={questionId ?? index} style={{ gap: 10 }}
          {...sticky.track(index, { number: index + 1, detail: q.status ? questionStatusLabels[q.status] : undefined, content: q.content })}>
          <SubmissionQuestions item={{ questions: [q] }} startIndex={index} />
          {q.correct_answer && !q.options?.some(o => o.is_correct === true) && <Text style={{ color: colors.textPrimary }}>Đáp án đúng · {q.correct_answer}</Text>}
          {q.quality_warning && <Feedback tone="info" message={q.quality_warning} />}
          {q.duplicate_check_status && !(q.duplicate_check_status === "COMPLETE" && warnings.length) && <Text style={{ color: colors.textMuted, fontSize: 13 }}>{checkStatus[q.duplicate_check_status]}</Text>}
          {warnings.length > 0 && questionId != null && <ReviewWarnings warnings={warnings} sessionId={id} questionId={questionId} />}
          {q.edit_log && <ReviewHistory log={q.edit_log} />}
          {!closed && questionId != null && <>
            {canRetryCheck(q) && <AppButton title="Yêu cầu dò trùng lại" compact variant="secondary" disabled={locked || editing != null}
              onPress={() => act({ kind: "retry", questionId })} />}
            {isEditing ? <ReviewQuestionEditor question={q} subjectId={data.subject_id} index={index} disabled={locked}
              onCancel={() => setEditing(undefined)} onSave={changes => act({ kind: "edit", questionId, changes })} />
              : selection ? <AppButton title={`Chọn câu ${index + 1}`} compact selected={selection.includes(questionId)}
                variant="secondary" disabled={locked} onPress={() => setSelection(ids => ids?.includes(questionId)
                  ? ids.filter(n => n !== questionId) : [...ids ?? [], questionId])} />
              : rejecting === questionId ? <AppCard style={{ gap: 12, borderWidth: 1, borderColor: colors.danger }}>
                <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>Từ chối câu {index + 1}</Text>
                {rejectFields}
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <AppButton title="Hủy" variant="ghost" style={{ flex: 1 }} disabled={mutation.isPending} onPress={() => setRejecting(undefined)} />
                  <AppButton requiresNetwork title="Xác nhận từ chối" icon="close" variant="danger" style={{ flex: 1 }} loading={mutation.isPending} disabled={locked}
                    onPress={() => act(rejectBody([questionId]))} />
                </View>
              </AppCard>
              : <View style={{ gap: 6 }}>
                {!focusMode && <View style={{ flexDirection: "row", gap: 8 }}>
                  <AppButton requiresNetwork title={`Duyệt câu ${index + 1}`} icon="check" style={{ flex: 1 }} disabled={locked || editing != null || rejecting != null}
                    onPress={() => act({ kind: "approve", questionIds: [questionId] })} />
                  <AppButton title={`Từ chối câu ${index + 1}`} icon="close" variant="secondary" style={{ flex: 1 }} disabled={locked || editing != null || rejecting != null}
                    onPress={() => { setReason(""); setCode("OTHER"); setRejecting(questionId); }} />
                </View>}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
                  <AppButton title={`Sửa câu ${index + 1}`} compact icon="edit" variant="ghost" disabled={locked || editing != null || rejecting != null} onPress={() => setEditing(questionId)} />
                  {questionId > 0 && <AppButton title="Tinh chỉnh bằng AI" accessibilityLabel={`Tinh chỉnh câu ${index + 1} bằng AI`} compact icon="sparkle"
                    variant="ghost" disabled={locked || editing != null || rejecting != null} onPress={() => {
                      if (focused && !locked && owner === questionBankScope()) setRefining({ id: questionId, number: index + 1, original: q });
                    }} />}
                </View>
              </View>}
          </>}
        </View>;
      })}
      {mode === "focus" && !closed && <View style={{ height: 96 }} />}
      {!closed && selection && <AppCard>
        <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>Đã chọn {selection.length} câu</Text>
        {rejectFields}
        {selection && <>
          <AppButton title={`Duyệt các câu đã chọn (${selection.length})`} disabled={locked || !selection.length}
            onPress={() => act({ kind: "approve", questionIds: selection })} />
          <AppButton title="Từ chối các câu đã chọn" variant="secondary" disabled={locked || !selection.length} onPress={() => reject(selection)} />
        </>}
      </AppCard>}
      {!closed && <AppCard style={{ gap: 10 }}>
        <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>Chốt kết quả</Text>
        <Text style={{ color: colors.textMuted, lineHeight: 21 }}>Khi chốt, các câu còn chờ duyệt sẽ bị từ chối và kết quả được khóa lại.</Text>
        <AppButton requiresNetwork icon="lock" title="Hoàn tất xét duyệt" disabled={locked || !data.items.length || editing != null || rejecting != null}
          onPress={() => Alert.alert("Chốt kết quả xét duyệt?", "Các câu còn chờ sẽ bị từ chối. Hệ thống khóa kết quả và ghi điểm cho các câu đã duyệt.", [
            { text: "Hủy", style: "cancel" }, { text: "Chốt kết quả", onPress: () => act({ kind: "complete" }) },
          ])} />
      </AppCard>}
    </>}
    {canShowRefinement && refining &&
      <AiRefinementSheet key={refining.id} owner={owner} questionId={refining.id} questionNumber={refining.number}
        question={refining.original} disabled={locked} onClose={() => setRefining(undefined)} />}
  </ScreenContainer>;
}

function FocusHeader({ items, cursor, onJump, disabled }: { items: ReviewQuestion[]; cursor: number; onJump: (index: number) => void; disabled: boolean }) {
  const { colors: c } = useAppTheme();
  const done = items.filter(q => q.status === "APPROVED" || q.status === "REJECTED").length;
  const current = items[cursor];
  const tone = (status?: string | null) => status === "APPROVED" ? { bg: c.success, fg: "#fff" } : status === "REJECTED" ? { bg: c.danger, fg: "#fff" } : { bg: c.surface, fg: c.textPrimary };
  return <AppCard style={{ padding: 14, gap: 12 }}>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={{ fontSize: 13, fontWeight: "800", letterSpacing: 0.4, color: c.textMuted }}>CÂU {cursor + 1}/{items.length}</Text>
      <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{done === items.length ? "Đã quyết định tất cả · có thể chốt kết quả" : `Đã quyết định ${done}/${items.length}`}</Text>
    </View>
    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceMuted, overflow: "hidden" }}><View style={{ width: `${(done / Math.max(items.length, 1)) * 100}%`, height: 6, backgroundColor: c.success }} /></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {items.map((q, i) => { const t = tone(q.status); return <Pressable key={q.question_id ?? i} accessibilityRole="button" accessibilityLabel={`Đến câu ${i + 1}`} accessibilityState={{ selected: i === cursor, disabled }} disabled={disabled} onPress={() => onJump(i)}
        style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: t.bg, borderWidth: i === cursor ? 2 : 1, borderColor: i === cursor ? c.primaryDark : c.divider }}>
        <Text style={{ fontWeight: "700", color: t.fg }}>{i + 1}</Text></Pressable>; })}
    </ScrollView>
    {current?.status && current.status !== "PENDING" && <Text style={{ fontSize: 12.5, color: c.textSecondary }}>Câu này {questionStatusLabels[current.status].toLowerCase()}. Bạn vẫn có thể đổi quyết định.</Text>}
  </AppCard>;
}
