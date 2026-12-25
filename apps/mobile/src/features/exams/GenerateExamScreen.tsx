import { useEffect, useState } from "react";
import { Switch, Text, View } from "react-native";
import { router } from "expo-router";
import { z } from "zod";
import { AppButton, AppTextInput, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { useSubjects } from "@/features/questionbank/queries";
import { Chip } from "@/components/Chip";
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
  const { colors: c } = useAppTheme(); const subjects = useSubjects(); const classes = useExamClasses(); const mutation = useGenerateExam();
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
  const subject = taughtSubjects.find(row => row.subject_id === form.subjectId);
  const subjectClasses = availableClasses.filter(row => row.subject_id === form.subjectId);
  // One quiet form: small section captions, chips for choices, and switches as plain rows — no stacked boxes.
  const caption = (text: string, hint?: string) => <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingTop: 6 }}>
    <Text style={{ color: c.textMuted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.4 }}>{text.toUpperCase()}</Text>
    {hint && <Text style={{ color: c.textMuted, fontSize: 12 }}>{hint}</Text>}
  </View>;
  const switchRow = (field: "useDifficulty" | "shuffle" | "answerKey", label: string, a11y = label) => <View key={field} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: c.divider }}>
    <Text style={{ color: c.textPrimary, fontSize: 15, flex: 1 }}>{label}</Text>
    <Switch accessibilityLabel={a11y} value={form[field]} disabled={disabled} onValueChange={value => edit({ [field]: value })} />
  </View>;
  return <ScreenContainer>
    {subjects.isPending || classes.isPending ? <LoadingState /> : <>
      {subjects.error && <ErrorState message={examError(subjects.error)} onRetry={() => void subjects.refetch()} />}
      {classes.error && <ErrorState message={examError(classes.error)} onRetry={() => void classes.refetch()} />}

      {caption("Môn học")}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {taughtSubjects.map((row, i) => <Chip key={row.subject_id ?? i} title={`${row.code ?? ""} ${row.name ?? "Môn chưa có tên"}`} label={row.code ?? row.name ?? "Môn học"} selected={form.subjectId === row.subject_id} disabled={disabled || row.subject_id == null}
          onPress={() => { if (form.subjectId !== row.subject_id) edit({ subjectId: row.subject_id ?? null, classIds: [], topics: [] }); }} />)}
      </View>
      {subject?.name && <Text style={{ color: c.textSecondary, fontSize: 13.5 }}>{subject.name}</Text>}
      {!taughtSubjects.length && !subjects.error && !classes.error && <Text style={{ color: c.textMuted, fontSize: 13.5 }}>Bạn chưa phụ trách lớp nào trong học kỳ này.</Text>}
      <Feedback tone="error" message={errors.subject_id ?? null} />

      {caption("Lớp áp dụng", form.subjectId != null && subjectClasses.length > 1 ? "Chọn được nhiều lớp" : undefined)}
      {form.subjectId == null ? <Text style={{ color: c.textMuted, fontSize: 13.5 }}>Chọn môn học trước.</Text>
        : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {subjectClasses.map((row, i) => <Chip key={`${row.course_class_id}:${i}`} title={row.class_code ?? "Lớp học phần"} icon={row.course_class_id != null && form.classIds.includes(row.course_class_id) ? "check" : undefined}
            selected={row.course_class_id != null && form.classIds.includes(row.course_class_id)} disabled={disabled || row.course_class_id == null} onPress={() => {
              const id = row.course_class_id!; edit({ classIds: form.classIds.includes(id) ? form.classIds.filter(v => v !== id) : [...form.classIds, id] });
            }} />)}
        </View>}
      <Feedback tone="error" message={errors.class_ids ?? null} />

      {caption("Thông tin đề")}
      <AppTextInput label="Tiêu đề" placeholder="Để trống để tự đặt tên" value={form.title} editable={!disabled} onChangeText={title => edit({ title })} />
      <AppTextInput label="Số câu" placeholder="Để trống để lấy theo ngân hàng" value={form.count} keyboardType="number-pad" editable={!disabled} error={errors.question_count} onChangeText={count => edit({ count })} />

      {form.subjectId != null && <>
        {caption("Ngân hàng câu hỏi", stock?.total_questions != null ? `${stock.total_questions} câu` : undefined)}
        {bank.isPending && <LoadingState rows={1} />}
        {bank.error && <ErrorState message={examError(bank.error)} onRetry={() => void bank.refetch()} />}
        <ExamStatistic statistic={stock?.statistic} />
        {!!stock?.topics?.length && <>
          <Text style={{ color: c.textMuted, fontSize: 13 }}>Chọn chủ đề để đặt trọng số (tổng bằng 1). Bỏ qua nếu lấy đều mọi chủ đề.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {stock.topics.map(topic => {
              const key = String(topic.topic_id ?? "untagged"); const name = topic.topic_name || "Chưa gắn chủ đề"; const chosen = form.topics.some(t => t.key === key);
              return <Chip key={key} title={`${name}${topic.total_questions == null ? "" : ` · ${topic.total_questions} câu`}`} selected={chosen} disabled={disabled}
                onPress={() => edit({ topics: chosen ? form.topics.filter(t => t.key !== key) : [...form.topics, { key, weight: "" }] })} />;
            })}
          </View>
          {form.topics.map(choice => {
            const topic = stock.topics?.find(t => String(t.topic_id ?? "untagged") === choice.key); const name = topic?.topic_name || "Chưa gắn chủ đề";
            return <AppTextInput key={choice.key} label={`Trọng số · ${name}`} placeholder="Ví dụ 0.5" value={choice.weight} keyboardType="decimal-pad" editable={!disabled}
              error={errors[`topic_weights.${choice.key}`]} onChangeText={weight => edit({ topics: form.topics.map(t => t.key === choice.key ? { key: choice.key, weight } : t) })} />;
          })}
          {form.topics.length > 0 && <Feedback {...topicWeights} />}
        </>}
        <Feedback tone="error" message={errors.topic_weights ?? null} />
      </>}

      {caption("Tùy chọn")}
      <View>
        {switchRow("useDifficulty", "Tự đặt tỷ lệ độ khó", "Cấu hình phân bổ độ khó")}
        {form.useDifficulty && <View style={{ paddingVertical: 10, gap: 10 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {([["easy", "Dễ"], ["medium", "Trung bình"], ["hard", "Khó"], ["unclassified", "Chưa phân loại"]] as const).map(([field, label]) =>
              <View key={field} style={{ width: "47%", flexGrow: 1 }}><AppTextInput label={label} value={form[field]} keyboardType="decimal-pad" editable={!disabled} error={errors[`difficulty_distribution.${field}`]} onChangeText={value => edit({ [field]: value })} /></View>)}
          </View>
          <Feedback {...difficulty} />
          <Feedback tone="error" message={errors.difficulty_distribution ?? null} />
        </View>}
        {switchRow("shuffle", "Đảo phương án trả lời")}
        {switchRow("answerKey", "Kèm bảng đáp án", "Kèm bảng đáp án trong cấu hình tạo đề")}
      </View>

      <Feedback tone="error" message={errors.form ?? (mutation.error ? examError(mutation.error, "generate") : null)} />
      {mutation.isSuccess && <Feedback tone="success" message="Đã tạo đề thi. Bạn có thể mở lại đề trong danh sách của mình." />}
      <AppButton icon="plus" title="Tạo đề thi" loading={mutation.isPending} disabled={disabled || !!subjects.error || !!classes.error || classes.isFetching} onPress={submit} />
    </>}
  </ScreenContainer>;
}
