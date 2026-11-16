import { useEffect, useState } from "react";
import { Alert } from "react-native";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { DemoNotice } from "./components";
import { ProposalEditor } from "./ProposalEditor";
import { proposalSchema, type Proposal } from "./proposal.model";
import { submissionMutationError } from "./submissions.service";
import { routeId } from "./model";
import { catalogErrorMessage } from "./queries";
import { questionBankScope } from "./selection.store";
import { mayManageSubmission } from "./submissions.model";
import { useSubmissionEdit } from "./submissions.edit.store";
import { useManageSubmission, useMySubmission } from "./submissions.queries";
import { ProposalHeading } from "./ProposalHeading";

export default function SubmissionEditScreen() {
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const id = routeId(params.sessionId);
  const owner = questionBankScope();
  const query = useMySubmission(id);
  const state = useSubmissionEdit();
  const mutation = useManageSubmission();
  const [prefillError, setPrefillError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [allowLeave, setAllowLeave] = useState(false);
  const [checked, setChecked] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const draft = state.owner === owner && state.id === id ? state.draft : null;
  useEffect(() => {
    if (!owner || owner !== questionBankScope() || id == null || !query.data || !mayManageSubmission(query.data)) return;
    try { state.start(owner, id, query.data); setPrefillError(null); }
    catch (error) { setPrefillError(error instanceof Error ? error.message : "Không thể prefill an toàn."); }
  }, [query.data, owner, id]);
  usePreventRemove(!!draft && state.dirty && !allowLeave, ({ repeat }) => {
    if (owner !== questionBankScope() || !useSubmissionEdit.getState().dirty) { setAllowLeave(true); repeat(); return; }
    Alert.alert("Chỉnh sửa chưa lưu", "Nội dung được giữ trong bộ nhớ phiên này. Rời màn hình?", [
      { text: "Ở lại", style: "cancel" }, { text: "Rời màn hình", onPress: () => { setAllowLeave(true); repeat(); } },
    ]);
  });
  const edit = (fn: (d: Proposal) => Proposal) => {
    if (!owner || !id || mutation.isPending) return;
    state.edit(owner, id, fn); setChecked(false); setErrors({}); mutation.reset();
  };
  const check = () => {
    const result = proposalSchema.safeParse(draft);
    if (!result.success) { setErrors(Object.fromEntries(result.error.issues.map(i => [i.path.join("."), i.message]))); return false; }
    setErrors({}); setChecked(true); return true;
  };
  const save = () => {
    if (!draft || !owner || !id || DEMO_MODE || mutation.isPending || mediaBusy || !mayManageSubmission(query.data) || !check()) return;
    const revision = state.revision;
    mutation.mutate({ owner, id, draft }, { onSuccess: () => {
      if (owner !== questionBankScope()) return;
      const current = useSubmissionEdit.getState();
      if (current.owner === owner && current.id === id && current.revision === revision) current.clear();
      setAllowLeave(true); router.replace({ pathname: "/question/submission", params: { sessionId: String(id) } });
    } });
  };
  return <ScreenContainer><DemoNotice />
    <ProposalHeading title="Chỉnh sửa phiên" description="Cập nhật thông tin và câu hỏi trước khi được xét duyệt." />
    {id == null ? <EmptyState title="Mã phiên không hợp lệ" /> : query.isPending ? <LoadingState /> : <>
      {query.error && <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && !mayManageSubmission(query.data) && <Feedback tone="error" message="Phiên không còn PENDING; không thể lưu thay đổi. Bản chỉnh sửa được giữ để bạn đối chiếu." />}
      {prefillError && <Feedback tone="error" message={prefillError} />}
      {draft && <>
        <Feedback tone="info" message="Chỉ phiên chờ duyệt mới có thể chỉnh sửa. Ảnh hiện có được giữ lại." />
        <ProposalEditor draft={draft} disabled={mutation.isPending} errors={errors} edit={edit} showSource={false} onMediaBusyChange={value => { setMediaBusy(value); setChecked(false); }} />
        <AppButton icon="check" title="Kiểm tra thay đổi" variant="secondary" disabled={mutation.isPending || mediaBusy} onPress={check} />
        {checked && <Feedback tone="info" message="Dữ liệu hợp lệ. Đọc lại nội dung trước khi lưu." />}
        <AppButton icon="check" title="Lưu thay đổi" loading={mutation.isPending} disabled={DEMO_MODE || !state.dirty || !checked || mutation.isPending || mediaBusy || query.isFetching || !!query.error || !mayManageSubmission(query.data)} onPress={save} />
      </>}
      <Feedback tone="error" message={mutation.error && mutation.variables?.owner === owner ? submissionMutationError(mutation.error) : null} />
      {state.owner === owner && state.draft && <AppButton title="Bỏ bản chỉnh sửa" variant="danger" disabled={mutation.isPending} onPress={() => Alert.alert("Bỏ thay đổi?", "Không ảnh hưởng nháp tạo mới ở Core 02.", [{ text: "Hủy", style: "cancel" }, { text: "Bỏ thay đổi", style: "destructive", onPress: () => { state.clear(); setAllowLeave(true); router.back(); } }])} />}
    </>}
  </ScreenContainer>;
}
