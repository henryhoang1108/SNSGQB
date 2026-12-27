import { useEffect, useState } from "react";
import { Alert } from "react-native";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useStickyQuestions } from "@/components/StickyQuestionHeader";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { ProposalEditor } from "./ProposalEditor";
import { proposalSchema, type Proposal } from "./proposal.model";
import { submissionMutationError } from "./submissions.service";
import { routeId } from "./model";
import { catalogErrorMessage, useEnrolledCourseClasses } from "./queries";
import { questionBankScope } from "./selection.store";
import { mayManageSubmission } from "./submissions.model";
import { useSubmissionEdit } from "./submissions.edit.store";
import { useManageSubmission, useMySubmission } from "./submissions.queries";
import { ProposalHeading } from "./ProposalHeading";
import { canDisplayCachedRead } from "@/api/cache-access";
import { errorMessage, validationMessage } from "@/utils/errors";

export default function SubmissionEditScreen() {
  const params = useLocalSearchParams<{ sessionId?: string | string[]; question?: string | string[] }>();
  const focus = routeId(params.question);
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
  const sticky = useStickyQuestions(state.draft?.questions.length ?? 0);
  const draft = state.owner === owner && state.id === id ? state.draft : null;
  const [choosingClass, setChoosingClass] = useState(false);
  const classes = useEnrolledCourseClasses(choosingClass || (!!draft && draft.course_class_id !== query.data?.course_class_id));
  const selectedClass = classes.data?.find(item => item.course_class_id === draft?.course_class_id);
  const originalClass = draft?.course_class_id === query.data?.course_class_id;
  const classCode = originalClass ? query.data?.class_code : selectedClass?.class_code;
  const subjectId = originalClass ? query.data?.subject_id : selectedClass?.subject_id;
  const eligibleClasses = (classes.data ?? []).filter(item => item.can_propose && item.course_class_id != null);
  useEffect(() => {
    if (!owner || owner !== questionBankScope() || id == null || !query.data || !mayManageSubmission(query.data)) return;
    try { state.start(owner, id, query.data); setPrefillError(null); }
    catch (error) { setPrefillError(errorMessage(error)); }
  }, [query.data, owner, id]);
  usePreventRemove(!!draft && state.dirty && !allowLeave, ({ repeat }) => {
    if (owner !== questionBankScope() || !useSubmissionEdit.getState().dirty) { setAllowLeave(true); repeat(); return; }
    Alert.alert("Chỉnh sửa chưa lưu", "Nội dung được giữ trong máy cho tới khi bạn đóng app. Rời màn hình?", [
      { text: "Ở lại", style: "cancel" }, { text: "Rời màn hình", onPress: () => { setAllowLeave(true); repeat(); } },
    ]);
  });
  const edit = (fn: (d: Proposal) => Proposal) => {
    if (!owner || !id || mutation.isPending || !mayManageSubmission(query.data)) return;
    state.edit(owner, id, fn); setChecked(false); setErrors({}); mutation.reset();
  };
  const check = () => {
    const result = proposalSchema.safeParse(draft);
    if (!result.success) { setErrors(Object.fromEntries(result.error.issues.map(i => [i.path.join("."), validationMessage(i)]))); return false; }
    setErrors({}); setChecked(true); return true;
  };
  const save = () => {
    if (!draft || !owner || !id || mutation.isPending || mediaBusy || !mayManageSubmission(query.data) || !check()) return;
    const revision = state.revision;
    mutation.mutate({ owner, id, draft }, { onSuccess: () => {
      if (owner !== questionBankScope()) return;
      const current = useSubmissionEdit.getState();
      if (current.owner === owner && current.id === id && current.revision === revision) current.clear();
      setAllowLeave(true); router.replace({ pathname: "/question/submission", params: { sessionId: String(id) } });
    } });
  };
  return <ScreenContainer onScroll={sticky.onScroll} overlay={sticky.overlay}>
    <ProposalHeading title="Chỉnh sửa đề xuất" description="Cập nhật thông tin và câu hỏi trước khi được xét duyệt." />
    {id == null ? <EmptyState title="Mã đề xuất không hợp lệ" /> : query.isPending ? <LoadingState /> : <>
      {query.error && <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && !mayManageSubmission(query.data) && <Feedback tone="error" message="Đề xuất đã được đưa vào duyệt nên không sửa được nữa. Nội dung bạn vừa sửa vẫn được giữ để đối chiếu." />}
      {prefillError && <Feedback tone="error" message={prefillError} />}
      {draft && query.data && canDisplayCachedRead(query.error) && <>
        <AppButton title={`Đổi lớp học phần · ${classCode ?? draft.course_class_id}`}
          variant="secondary" disabled={mutation.isPending || mediaBusy || !mayManageSubmission(query.data)} onPress={() => setChoosingClass(!choosingClass)} />
        {choosingClass && (classes.error ? <ErrorState message={catalogErrorMessage(classes.error)} onRetry={() => void classes.refetch()} />
          : classes.isPending ? <LoadingState /> : !eligibleClasses.length ? <EmptyState title="Chưa có lớp để chuyển trong học kỳ hiện tại" /> : eligibleClasses.map(item =>
            <AppButton key={item.course_class_id} title={[item.class_code, item.subject_name, item.semester_name].filter(Boolean).join(" · ") || "Lớp học phần"}
              selected={draft.course_class_id === item.course_class_id} disabled={mutation.isPending || mediaBusy || !mayManageSubmission(query.data)}
              variant="ghost" onPress={() => {
                edit(d => ({ ...d, course_class_id: item.course_class_id!,
                  questions: subjectId != null && subjectId === item.subject_id ? d.questions : d.questions.map(q => ({ ...q, topic_id: undefined })) }));
                setChoosingClass(false);
              }} />))}
        <ProposalEditor track={sticky.track} draft={draft} subjectId={subjectId} disabled={mutation.isPending || !mayManageSubmission(query.data)} errors={errors} edit={edit}
          focusIndex={focus != null ? focus - 1 : undefined} sourceLabel="Thay nguồn tài liệu (tùy chọn)" onMediaBusyChange={value => { setMediaBusy(value); setChecked(false); }} />
        <AppButton icon="check" title="Kiểm tra thay đổi" variant="secondary" disabled={mutation.isPending || mediaBusy} onPress={check} />
        {checked && <Feedback tone="info" message="Dữ liệu hợp lệ. Đọc lại nội dung trước khi lưu." />}
        <AppButton requiresNetwork icon="check" title="Lưu thay đổi" loading={mutation.isPending} disabled={!state.dirty || !checked || mutation.isPending || mediaBusy || query.isFetching || !!query.error || !mayManageSubmission(query.data)} onPress={save} />
      </>}
      <Feedback tone="error" message={mutation.error && mutation.variables?.owner === owner ? submissionMutationError(mutation.error) : null} />
      {state.owner === owner && state.draft && <AppButton title="Bỏ bản chỉnh sửa" variant="danger" disabled={mutation.isPending} onPress={() => Alert.alert("Bỏ thay đổi?", "Các thay đổi chưa lưu sẽ bị bỏ.", [{ text: "Hủy", style: "cancel" }, { text: "Bỏ thay đổi", style: "destructive", onPress: () => { state.clear(); setAllowLeave(true); router.back(); } }])} />}
    </>}
  </ScreenContainer>;
}
