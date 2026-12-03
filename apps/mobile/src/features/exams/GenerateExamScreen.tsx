import { useEffect, useState } from "react";
import { Switch, Text, View } from "react-native";
import { router } from "expo-router";
import { z } from "zod";
import { AppButton, AppCard, AppTextInput, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { useSubjects } from "@/features/questionbank/queries";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useExamBank, useExamClasses, useExamOwner, useGenerateExam } from "./queries";
import { ExamStatistic } from "./components";
import { canDisplayCachedRead } from "@/api/cache-access";
import { mapGenerateForm, ratioProgress, type GenerateForm } from "./model";
import { validationMessage } from "@/utils/errors";
import { examError } from "./service";

const initialForm: GenerateForm = { subjectId: null, classIds: [], title: "", count: "", useDifficulty: false, easy: "0.3", medium: "0.5", hard: "0.2", unclassified: "0", topics: [], shuffle: false, answerKey: false };

export default function GenerateExamScreen() {
  const owner = useExamOwner(); const role = useAuthStore(s => s.user?.role);
  if (role !== "LECTURER") return <ScreenContainer><Feedback tone="info" message="Tạo đề thi dành cho giảng viên." /></ScreenContainer>;
  return owner ? <GenerateFormScreen key={owner} owner={owner} /> : <LoadingState />;
}
function GenerateFormScreen({ owner }: { owner: string }) {
  const { colors: c, typography } = useAppTheme(); const subjects = useSubjects(); const classes = useExamClasses(); const mutation = useGenerateExam();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useUnsavedChanges(!mutation.isSuccess && JSON.stringify(form) !== JSON.stringify(initialForm), mutation.isPending);
  const createdExamId = mutation.data?.exam_id;
  useEffect(() => {
    if (createdExamId != null && owner === questionBankScope()) {
      router.replace({ pathname: "/question/exam-detail", params: { examId: String(createdExamId) } });
    }
  }, [createdExamId, owner]);
  const bank = useExamBank(form.subjectId);
  const stock = canDisplayCachedRead(bank.error) ? bank.data : undefined;
  const availableClasses = canDisplayCachedRead(classes.error) ? (classes.data ?? []).filter(c => c.active_semester !== false) : [];
  const taughtSubjects = (canDisplayCachedRead(subjects.error) ? subjects.data ?? [] : [])
    .filter(subject => availableClasses.some(row => row.subject_id === subject.subject_id));
  const disabled = mutation.isPending || mutation.isSuccess;
  const difficulty = ratioProgress([form.easy, form.medium, form.hard, form.unclassified]);
  const topicWeights = ratioProgress(form.topics.map(topic => topic.weight));
  const edit = (patch: Partial<GenerateForm>) => { if (!disabled) { setForm(value => ({ ...value, ...patch })); setErrors({}); mutation.reset(); } };
  const submit = () => {
    if (disabled || owner !== questionBankScope()) return;
    try {
      const body = mapGenerateForm(form); setErrors({});
      mutation.mutate({ owner, body });
    } catch (error) {
      setErrors(error instanceof z.ZodError ? Object.fromEntries(error.issues.map(i => [i.path.join("."), validationMessage(i)])) : { form: examError(error) });
    }
  };
  return <ScreenContainer><Text style={{ ...typography.heading, color: c.textPrimary }}>Tạo đề từ ngân hàng câu hỏi</Text>
    {subjects.isPending || classes.isPending ? <LoadingState /> : <>
      {subjects.error && <ErrorState message={examError(subjects.error)} onRetry={() => void subjects.refetch()} />}
      {classes.error && <ErrorState message={examError(classes.error)} onRetry={() => void classes.refetch()} />}
      <AppCard><Text style={{ color: c.textPrimary, fontWeight: "600" }}>Môn học *</Text>
        {taughtSubjects.map((subject, i) => <AppButton key={subject.subject_id ?? i} title={`${subject.code ?? ""} ${subject.name ?? "Môn chưa có tên"}`} selected={form.subjectId === subject.subject_id} variant="secondary" disabled={disabled || subject.subject_id == null} onPress={() => { if (form.subjectId !== subject.subject_id) edit({ subjectId: subject.subject_id ?? null, classIds: [], topics: [] }); }} />)}
        {!taughtSubjects.length && !subjects.error && !classes.error && <Feedback tone="info" message="Bạn chưa có lớp phụ trách trong học kỳ hiện tại." />}
        <Feedback tone="error" message={errors.subject_id ?? null} />
      </AppCard>
      <AppCard><Text style={{ color: c.textPrimary, fontWeight: "600" }}>Lớp áp dụng * (chọn nhiều)</Text>
        {availableClasses.filter(row => row.subject_id === form.subjectId).map((row, i) => <AppButton key={`${row.course_class_id}:${i}`} title={`${row.course_class_id != null && form.classIds.includes(row.course_class_id) ? "✓ " : ""}${row.class_code ?? `Lớp #${row.course_class_id ?? "?"}`}${row.semester_name ? ` · ${row.semester_name}` : ""}`} variant="secondary" disabled={disabled || row.course_class_id == null} onPress={() => {
          const id = row.course_class_id!; edit({ classIds: form.classIds.includes(id) ? form.classIds.filter(v => v !== id) : [...form.classIds, id] });
        }} />)}
        {form.subjectId == null && !!taughtSubjects.length && <Feedback tone="info" message="Chọn môn học để xem các lớp bạn đang phụ trách." />}
        <Feedback tone="error" message={errors.class_ids ?? null} />
      </AppCard>
      <AppTextInput label="Tiêu đề (bỏ trống để tạo tự động)" value={form.title} editable={!disabled} onChangeText={title => edit({ title })} />
      <AppTextInput label="Số câu (tùy chọn)" value={form.count} keyboardType="number-pad" editable={!disabled} error={errors.question_count} onChangeText={count => edit({ count })} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Switch accessibilityLabel="Cấu hình phân bổ độ khó" value={form.useDifficulty} disabled={disabled} onValueChange={useDifficulty => edit({ useDifficulty })} /><Text style={{ color: c.textPrimary, flex: 1 }}>Cấu hình tỷ lệ độ khó (tổng bằng 1)</Text></View>
      {form.useDifficulty && <AppCard>{([ ["easy", "Dễ"], ["medium", "Trung bình"], ["hard", "Khó"], ["unclassified", "Chưa phân loại"] ] as const).map(([field, label]) => <AppTextInput key={field} label={`${label} (0–1)`} value={form[field]} keyboardType="decimal-pad" editable={!disabled} error={errors[`difficulty_distribution.${field}`]} onChangeText={value => edit({ [field]: value })} />)}
        <Feedback {...difficulty} />
        <Feedback tone="error" message={errors.difficulty_distribution ?? null} />
      </AppCard>}
      {form.subjectId != null && <AppCard><Text style={{ color: c.textPrimary, fontWeight: "600" }}>Ngân hàng câu hỏi và trọng số chủ đề</Text>
        {bank.isPending && <LoadingState />}
        {bank.error && <ErrorState message={examError(bank.error)} onRetry={() => void bank.refetch()} />}
        {stock?.total_questions != null && <Text style={{ color: c.textPrimary }}>{stock.total_questions} câu có thể tạo đề</Text>}
        <ExamStatistic statistic={stock?.statistic} />
        {!!stock?.topics?.length && <Text style={{ color: c.textMuted }}>Chọn các chủ đề để đặt trọng số. Tổng trọng số bằng 1.</Text>}
        {stock?.topics?.map(topic => {
          const key = String(topic.topic_id ?? "untagged");
          const name = topic.topic_name || "Chưa gắn chủ đề";
          const choice = form.topics.find(t => t.key === key);
          return <View key={key} style={{ gap: 6 }}>
            <AppButton title={`${name}${topic.total_questions == null ? "" : ` · ${topic.total_questions} câu`}`} selected={!!choice} variant="secondary" disabled={disabled}
              onPress={() => edit({ topics: choice ? form.topics.filter(t => t.key !== key) : [...form.topics, { key, weight: "" }] })} />
            <ExamStatistic statistic={topic.statistic} />
            {choice && <AppTextInput label={`Trọng số · ${name}`} value={choice.weight} keyboardType="decimal-pad" editable={!disabled}
              error={errors[`topic_weights.${key}`]}
              onChangeText={weight => edit({ topics: form.topics.map(t => t.key === key ? { key, weight } : t) })} />}
          </View>;
        })}
        {form.topics.length > 0 && <Feedback {...topicWeights} />}
        <Feedback tone="error" message={errors.topic_weights ?? null} />
      </AppCard>}
      {([ ["shuffle", "Đảo phương án trả lời"], ["answerKey", "Kèm bảng đáp án trong cấu hình tạo đề"] ] as const).map(([field, label]) => <View key={field} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Switch accessibilityLabel={label} value={form[field]} disabled={disabled} onValueChange={value => edit({ [field]: value })} /><Text style={{ color: c.textPrimary, flex: 1 }}>{label}</Text></View>)}
      <Feedback tone="error" message={errors.form ?? (mutation.error ? examError(mutation.error, "generate") : null)} />
      {mutation.isSuccess && <Feedback tone="success" message="Đã tạo đề thi. Bạn có thể mở lại đề trong danh sách của mình." />}
      <AppButton icon="plus" title="Tạo đề thi" loading={mutation.isPending} disabled={disabled || !!subjects.error || !!classes.error || classes.isFetching} onPress={submit} />
      <AppButton title="Đề thi của tôi" variant="secondary" onPress={() => router.replace("/question/exams")} />
    </>}
  </ScreenContainer>;
}
