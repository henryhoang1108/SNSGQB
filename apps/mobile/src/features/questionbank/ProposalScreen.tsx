import { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";
import { router, usePreventRemove } from "expo-router";
import { AppButton, AppCard, EmptyState, Feedback, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope, useCourseClassSelection } from "./selection.store";
import { useProposalDraft } from "./proposal.store";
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
    <ProposalHeading title="Đã gửi đề xuất" description="Bạn có thể theo dõi kết quả trong mục Đề xuất của tôi." icon="check" />
    <AppCard>
      <SubmissionStatus status={result.status} />
      {result.session_code && <Text selectable style={{ ...typography.heading, color: c.textPrimary }}>{result.session_code}</Text>}
      {result.session_id != null && <Text style={{ color: c.textMuted }}>Mã phiên: {result.session_id}</Text>}
      {result.question_count != null && <Text style={{ color: c.textPrimary }}>{result.question_count} câu hỏi</Text>}
      {result.semester_name && <Text style={{ color: c.textMuted }}>{result.semester_name}</Text>}
    </AppCard>
    <AppButton icon="exam" title="Xem đề xuất của tôi" onPress={() => router.replace("/question/submissions")} />
    <AppButton icon="book" title="Về ngân hàng câu hỏi" variant="secondary" onPress={() => router.replace("/(tabs)/questions")} />
  </ScreenContainer>;
  if (!item || !draft) return <ScreenContainer><ProposalHeading title="Tạo phiên đề xuất" description="Chọn lớp học phần trước khi soạn câu hỏi." /><EmptyState title="Chưa chọn lớp học phần" /><AppButton icon="people" title="Chọn lớp" onPress={() => router.replace("/question/classes")} /></ScreenContainer>;
  const differentClass = draft.course_class_id !== item.course_class_id;
  const questionsReady = draft.questions.filter(question => proposalQuestionSchema.safeParse(question).success).length;
  return <ScreenContainer>
    <ProposalHeading title="Tạo phiên đề xuất" description="Thông tin phiên, câu hỏi và đáp án của bạn." />
    <AppCard style={{ padding: 18, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><View style={{ flex: 1 }}><ProposalSection title={item.class_code || `Lớp #${item.course_class_id}`} detail={[item.subject_name || item.subject_code, item.semester_name].filter(Boolean).join(" · ")} icon="people" /></View><AppButton compact title="Đổi lớp" variant="ghost" disabled={mutation.isPending} onPress={() => router.push("/question/classes")} /></View>
      {item.can_propose !== true && <Feedback tone="info" message="Lớp này chưa được phép gửi đề xuất." />}
    </AppCard>
    {differentClass ? <><Feedback tone="error" message="Bản nháp thuộc lớp khác. Chọn lại lớp cũ hoặc xóa bản nháp trước khi bắt đầu." /><AppButton title="Xóa bản nháp cũ" variant="danger" onPress={() => Alert.alert("Xóa bản nháp?", "Không thể khôi phục.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => { state.clear(); state.start(scope!, item.course_class_id!); } }])} /></> : <>
    <ProposalEditor draft={draft} subjectId={item.subject_id} disabled={mutation.isPending} errors={errors} edit={edit} onMediaBusyChange={value => { setMediaBusy(value); setReview(false); }} />
    <AppCard style={{ padding: 18, gap: 14 }}>
    <ProposalSection title="Kiểm tra & gửi" detail={`${draft.questions.length} câu hỏi trong bản nháp`} icon="send" />
    <Feedback tone={questionsReady >= 3 && questionsReady === draft.questions.length ? "success" : questionsReady >= 2 ? "warning" : "info"}
      message={questionsReady < 3 ? `${questionsReady}/3 câu hợp lệ · Còn thiếu ${3 - questionsReady} câu` :
        questionsReady < draft.questions.length ? `${draft.questions.length - questionsReady} câu còn thiếu nội dung hoặc đáp án` : "Đã đủ số câu hợp lệ."} />
    <AppButton icon="check" title="Kiểm tra bản nháp" variant="secondary" disabled={mutation.isPending || mediaBusy} onPress={check} />
    {Object.keys(errors).length > 0 && <Feedback tone="error" message="Có mục chưa hợp lệ. Mở các thẻ được đánh dấu để kiểm tra." />}
    {review && <Feedback tone="info" message="Bản nháp hợp lệ. Đọc lại câu hỏi và đáp án trước khi gửi." />}
    <Feedback tone="error" message={mutation.error && resultOwner === scope ? proposalError(mutation.error) : null} />
    <AppButton icon="send" title="Gửi đề xuất" loading={mutation.isPending} disabled={!review || item.can_propose !== true || mutation.isPending || mediaBusy} onPress={send} />
    </AppCard>
    </>}
  </ScreenContainer>;
}
