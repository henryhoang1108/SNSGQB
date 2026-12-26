import { Confetti } from "@/components/Confetti";
import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { router, usePreventRemove } from "expo-router";
import { useStickyQuestions } from "@/components/StickyQuestionHeader";
import { AppButton, AppCard, EmptyState, Feedback, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope, useCourseClassSelection } from "./selection.store";
import { useProposalDraft } from "./proposal.store";
import { scheduleLocalUndo } from "@/store/undo.store";
import { proposalQuestionSchema, proposalSchema, type Proposal } from "./proposal.model";
import { validationMessage } from "@/utils/errors";
import { useSubmitProposal } from "./proposal.hooks";
import { proposalError } from "./proposal.service";
import { ProposalEditor } from "./ProposalEditor";
import { ProposalHeading, ProposalSection } from "./ProposalHeading";
import { SubmissionStatus } from "./submissions.components";

export default function ProposalScreen() {
  const { colors: c, typography } = useAppTheme();
  const [allowLeave, setAllowLeave] = useState(false);
  const selection = useCourseClassSelection();
  const state = useProposalDraft();
  const scope = questionBankScope();
  const mutation = useSubmitProposal();
  const [review, setReview] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [mediaBusy, setMediaBusy] = useState(false);
  const sticky = useStickyQuestions(state.draft?.questions.length ?? 0);
  const item = selection.owner === scope ? selection.selected : null;
  const draft = state.owner === scope ? state.draft : null;
  const [resultOwner, setResultOwner] = useState<string | null>(null);
  const result = resultOwner === scope ? mutation.data : undefined;
  useEffect(() => {
    if (scope && item?.course_class_id && !result) state.start(scope, item.course_class_id);
  }, [scope, item?.course_class_id, result]);
  usePreventRemove(!!draft && !allowLeave && !!scope, ({ repeat }) => {
    if (scope !== questionBankScope()) { setAllowLeave(true); repeat(); return; }
    Alert.alert("Bản nháp chưa gửi", "Bản nháp được giữ trong bộ nhớ phiên này. Rời màn hình?", [
      { text: "Ở lại", style: "cancel" },
      { text: "Rời màn hình", onPress: () => { setAllowLeave(true); repeat(); } },
    ]);
  });
  const edit = (fn: (d: Proposal) => Proposal) => {
    if (scope && !mutation.isPending) { state.update(scope, fn); setReview(false); setErrors({}); mutation.reset(); }
  };
  const check = () => {
    const parsed = proposalSchema.safeParse(draft);
    if (!parsed.success) { setErrors(Object.fromEntries(parsed.error.issues.map(i => [i.path.join("."), validationMessage(i)]))); return false; }
    setErrors({}); setReview(true); return true;
  };
  const send = () => {
    if (!scope || !draft || mutation.isPending || mediaBusy || !check() || item?.can_propose !== true) return;
    setResultOwner(scope);
    mutation.mutate({ owner: scope, draft, revision: state.revision });
  };
  if (result && resultOwner === scope) return <ScreenContainer>
    <View><ProposalHeading title="Đã gửi đề xuất" description="Bạn có thể theo dõi kết quả trong mục Đề xuất của tôi." icon="check" /><Confetti burstKey={result.session_id ?? 0} pieces={28} /></View>
    <AppCard>
      <SubmissionStatus status={result.status} />
      {result.session_code && <Text selectable style={{ ...typography.heading, color: c.textPrimary }}>{result.session_code}</Text>}
      {result.session_id != null && <Text style={{ color: c.textMuted }}>Mã phiên: {result.session_id}</Text>}
      {result.question_count != null && <Text style={{ color: c.textPrimary }}>{result.question_count} câu hỏi</Text>}
      {result.semester_name && <Text style={{ color: c.textMuted }}>{result.semester_name}</Text>}
    </AppCard>
    <Feedback tone="info" message="Phát hiện sai sót? Bạn vẫn sửa được phiên khi giảng viên chưa bắt đầu duyệt." />
    {result.session_id != null && <AppButton icon="edit" title="Xem lại & chỉnh sửa" onPress={() => router.replace({ pathname: "/question/submission", params: { sessionId: String(result.session_id) } })} />}
    <AppButton icon="exam" title="Xem đề xuất của tôi" variant={result.session_id != null ? "secondary" : "primary"} onPress={() => router.replace("/question/submissions")} />
    <AppButton icon="book" title="Về ngân hàng câu hỏi" variant="secondary" onPress={() => router.replace("/(tabs)/questions")} />
  </ScreenContainer>;
  if (!item || !draft) return <ScreenContainer><ProposalHeading title="Tạo phiên đề xuất" description="Chọn lớp học phần trước khi soạn câu hỏi." /><EmptyState title="Chưa chọn lớp học phần" /><AppButton icon="people" title="Chọn lớp" onPress={() => router.replace("/question/classes")} /></ScreenContainer>;
  const differentClass = draft.course_class_id !== item.course_class_id;
  const questionsReady = draft.questions.filter(question => proposalQuestionSchema.safeParse(question).success).length;
  return <ScreenContainer onScroll={sticky.onScroll} overlay={sticky.overlay}>
    <ProposalHeading title="Tạo phiên đề xuất" description="Thông tin phiên, câu hỏi và đáp án của bạn." />
    <AppCard style={{ padding: 18, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><View style={{ flex: 1 }}><ProposalSection title={item.class_code || "Lớp học phần"} detail={[item.subject_name || item.subject_code, item.semester_name].filter(Boolean).join(" · ")} icon="people" /></View><AppButton compact title="Đổi lớp" variant="ghost" disabled={mutation.isPending} onPress={() => router.push("/question/classes")} /></View>
      {item.can_propose !== true && <Feedback tone="info" message="Lớp này chưa được phép gửi đề xuất." />}
    </AppCard>
    {differentClass ? <><Feedback tone="error" message="Bản nháp thuộc lớp khác. Chọn lại lớp cũ hoặc xóa bản nháp trước khi bắt đầu." /><AppButton title="Xóa bản nháp cũ" variant="danger" onPress={() => Alert.alert("Xóa bản nháp?", "Bản nháp cũ sẽ bị xóa. Bạn có thể hoàn tác trong vài giây.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => {
      const old = { owner: state.owner, draft: state.draft }; const classId = item.course_class_id!;
      const replace = () => { useProposalDraft.getState().clear(); useProposalDraft.getState().start(scope!, classId); };
      replace();
      scheduleLocalUndo({ label: "Đã xóa bản nháp cũ", undo: () => { if (old.owner && old.draft) useProposalDraft.getState().restore(old.owner, old.draft); }, redo: replace });
    } }])} /></> : <>
    <Pressable accessibilityRole="button" accessibilityLabel="Nhập từ file (PDF, DOCX)" disabled={mutation.isPending} onPress={() => router.push("/question/import")}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 20, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.primary, backgroundColor: c.primarySoft, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: c.primaryDark, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={20} color={c.onHero} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontWeight: "700", fontSize: 15, color: c.textPrimary }}>Nhập từ file PDF / DOCX</Text>
        <Text style={{ fontSize: 12.5, color: c.textSecondary }}>Đã soạn sẵn câu hỏi? Tải lên, duyệt từng câu rồi thêm vào bản nháp.</Text>
      </View>
      <Icon name="chevron" size={15} color={c.textMuted} />
    </Pressable>
    <ProposalEditor track={sticky.track} draft={draft} subjectId={item.subject_id} disabled={mutation.isPending} errors={errors} edit={edit} onMediaBusyChange={value => { setMediaBusy(value); setReview(false); }} />
    <AppCard style={{ padding: 18, gap: 14 }}>
    <ProposalSection title="Kiểm tra & gửi" detail={`${draft.questions.length} câu hỏi trong bản nháp`} icon="send" />
    <Feedback tone={questionsReady >= 3 && questionsReady === draft.questions.length ? "success" : questionsReady >= 2 ? "warning" : "info"}
      message={questionsReady < 3 ? `${questionsReady}/3 câu hợp lệ · Còn thiếu ${3 - questionsReady} câu` :
        questionsReady < draft.questions.length ? `${draft.questions.length - questionsReady} câu còn thiếu nội dung hoặc đáp án` : "Đã đủ số câu hợp lệ."} />
    <AppButton icon="check" title="Kiểm tra bản nháp" variant="secondary" disabled={mutation.isPending || mediaBusy} onPress={check} />
    {Object.keys(errors).length > 0 && <Feedback tone="error" message="Có mục chưa hợp lệ. Mở các thẻ được đánh dấu để kiểm tra." />}
    {review && <Feedback tone="info" message="Bản nháp hợp lệ. Đọc lại câu hỏi và đáp án trước khi gửi." />}
    <Feedback tone="error" message={mutation.error && resultOwner === scope ? proposalError(mutation.error) : null} />
    <AppButton requiresNetwork icon="send" title="Gửi đề xuất" loading={mutation.isPending} disabled={!review || item.can_propose !== true || mutation.isPending || mediaBusy} onPress={send} />
    </AppCard>
    </>}
  </ScreenContainer>;
}
