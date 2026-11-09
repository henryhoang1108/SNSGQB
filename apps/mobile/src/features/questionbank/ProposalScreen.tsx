import { useEffect, useState } from "react";
import { Alert, Text } from "react-native";
import { router, usePreventRemove } from "expo-router";
import { AppButton, AppCard, EmptyState, Feedback, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { DemoNotice } from "./components";
import { questionBankScope, useCourseClassSelection } from "./selection.store";
import { useProposalDraft } from "./proposal.store";
import { proposalSchema, type Proposal } from "./proposal.model";
import { useSubmitProposal } from "./proposal.hooks";
import { proposalError } from "./proposal.service";
import { ProposalEditor } from "./ProposalEditor";

export default function ProposalScreen() {
  const { colors: c, typography } = useAppTheme();
  const [allowLeave, setAllowLeave] = useState(false);
  const selection = useCourseClassSelection();
  const state = useProposalDraft();
  const scope = questionBankScope();
  const mutation = useSubmitProposal();
  const [review, setReview] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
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
    if (!parsed.success) { setErrors(Object.fromEntries(parsed.error.issues.map(i => [i.path.join("."), i.message]))); return false; }
    setErrors({}); setReview(true); return true;
  };
  const send = () => {
    if (!scope || !draft || mutation.isPending || !check() || DEMO_MODE || item?.can_propose !== true) return;
    setResultOwner(scope);
    mutation.mutate({ owner: scope, draft, revision: state.revision });
  };
  const heading = (s: string) => <Text style={{ ...typography.subheading, color: c.textPrimary }}>{s}</Text>;
  if (result && resultOwner === scope) return <ScreenContainer>
    {heading("Server đã xác nhận đề xuất")}
    <AppCard>{Object.entries(result).map(([key, value]) => <Text key={key} selectable style={{ color: c.textPrimary }}>{key}: {String(value)}</Text>)}</AppCard>
    {!Object.keys(result).length && <Feedback tone="info" message="Server xác nhận thành công nhưng không trả thông tin phiên." />}
    <AppButton title="Xem đề xuất của tôi" variant="secondary" onPress={() => router.replace("/question/submissions")} />
    <AppButton title="Về Question Bank" onPress={() => router.replace("/(tabs)/questions")} />
  </ScreenContainer>;
  if (!item || !draft) return <ScreenContainer><EmptyState title="Chưa chọn lớp học phần" /><AppButton title="Chọn lớp" onPress={() => router.replace("/question/classes")} /></ScreenContainer>;
  const differentClass = draft.course_class_id !== item.course_class_id;
  return <ScreenContainer><DemoNotice />
    {heading("Đề xuất câu hỏi")}
    <AppCard>{heading(item.class_code || `Lớp #${item.course_class_id}`)}
      <Text style={{ color: c.textMuted }}>{item.subject_name || item.subject_code} · {item.semester_name}</Text>
      <Feedback tone="info" message={item.can_propose === true ? "Lớp được phép đề xuất theo dữ liệu hiện có; quyền sẽ được kiểm tra lại trước khi gửi." : "Chưa được phép đề xuất cho lớp này."} />
    </AppCard>
    {differentClass ? <><Feedback tone="error" message="Bản nháp thuộc lớp khác. Chọn lại lớp cũ hoặc xóa bản nháp trước khi bắt đầu." /><AppButton title="Xóa bản nháp cũ" variant="danger" onPress={() => Alert.alert("Xóa bản nháp?", "Không thể khôi phục.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => { state.clear(); state.start(scope!, item.course_class_id!); } }])} /></> : <>
    <ProposalEditor draft={draft} disabled={mutation.isPending} errors={errors} edit={edit} />
    <AppButton title="Kiểm tra bản nháp" disabled={mutation.isPending} onPress={check} />
    {review && <Feedback tone="info" message={`Đã kiểm tra ${draft.questions.length} câu hỏi. Hãy đọc lại tiêu đề, nội dung, các đáp án đúng phía trên trước khi gửi.`} />}
    {DEMO_MODE && <Feedback tone="info" message="Demo chỉ dùng thử form. Cần Live Mode và tài khoản thật để gửi đề xuất." />}
    <Feedback tone="error" message={mutation.error && resultOwner === scope ? proposalError(mutation.error) : null} />
    <AppButton title={DEMO_MODE ? "Cần Live Mode để gửi thật" : "Gửi đề xuất"} loading={mutation.isPending} disabled={DEMO_MODE || !review || item.can_propose !== true || mutation.isPending} onPress={send} />
    </>}
  </ScreenContainer>;
}
