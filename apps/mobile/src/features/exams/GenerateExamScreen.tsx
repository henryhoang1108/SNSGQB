import { useState } from "react";
import { Switch, Text, View } from "react-native";
import { router } from "expo-router";
import { z } from "zod";
import { AppButton, AppCard, AppTextInput, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { DEMO_MODE } from "@/demo";
import { DemoNotice } from "@/features/questionbank/components";
import { useSubjects } from "@/features/questionbank/queries";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useExamClasses, useExamOwner, useGenerateExam } from "./queries";
import { mapGenerateForm, type GenerateForm } from "./model";
import { examError } from "./service";

export default function GenerateExamScreen() {
  const owner = useExamOwner(); const role = useAuthStore(s => s.user?.role);
  if (!DEMO_MODE && role !== "LECTURER") return <ScreenContainer><Feedback tone="info" message="Theo Swagger, sinh viên không có quyền tạo đề thi." /></ScreenContainer>;
  return owner ? <GenerateFormScreen key={owner} owner={owner} /> : <LoadingState />;
}
function GenerateFormScreen({ owner }: { owner: string }) {
  const { colors: c, typography } = useAppTheme(); const subjects = useSubjects(); const classes = useExamClasses(); const mutation = useGenerateExam();
  const [form, setForm] = useState<GenerateForm>({ subjectId: null, classIds: [], title: "", count: "", useDifficulty: false, easy: "0.3", medium: "0.5", hard: "0.2", unclassified: "0", topics: [], shuffle: false, answerKey: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const disabled = mutation.isPending || mutation.isSuccess;
  const edit = (patch: Partial<GenerateForm>) => { if (!disabled) { setForm(value => ({ ...value, ...patch })); setErrors({}); mutation.reset(); } };
  const submit = () => {
    if (disabled || DEMO_MODE || owner !== questionBankScope()) return;
    try {
      const body = mapGenerateForm(form); setErrors({});
      mutation.mutate({ owner, body }, { onSuccess: data => {
        if (owner === questionBankScope() && data.exam_id != null) router.replace({ pathname: "/question/exam-detail", params: { examId: String(data.exam_id) } });
      } });
    } catch (error) {
      setErrors(error instanceof z.ZodError ? Object.fromEntries(error.issues.map(i => [i.path.join("."), i.message])) : { form: examError(error) });
    }
  };
  return <ScreenContainer><DemoNotice /><Text style={{ ...typography.heading, color: c.textPrimary }}>Tạo đề từ ngân hàng câu hỏi</Text>
    <Feedback tone="info" message="Backend chọn câu đã APPROVED theo môn, phân bổ độ khó và trọng số bạn cung cấp. Không có chức năng làm bài tính giờ ở đây." />
    {subjects.isPending || classes.isPending ? <LoadingState /> : <>
      {subjects.error && <ErrorState message={examError(subjects.error)} onRetry={() => void subjects.refetch()} />}
      {classes.error && <ErrorState message={examError(classes.error)} onRetry={() => void classes.refetch()} />}
      <AppCard><Text style={{ color: c.textPrimary, fontWeight: "600" }}>Môn học *</Text>
        {(subjects.data ?? []).map((subject, i) => <AppButton key={`${subject.subject_id}:${i}`} title={`${form.subjectId === subject.subject_id ? "✓ " : ""}${subject.code ?? ""} ${subject.name ?? "Môn chưa có tên"}`} variant="secondary" disabled={disabled || subject.subject_id == null} onPress={() => edit({ subjectId: subject.subject_id ?? null, classIds: [] })} />)}
        {!subjects.data?.length && <Feedback tone="info" message="Chưa có môn học. Hãy tải lại danh mục." />}
        <Feedback tone="error" message={errors.subject_id ?? null} />
      </AppCard>
      <AppCard><Text style={{ color: c.textPrimary, fontWeight: "600" }}>Lớp áp dụng * (chọn nhiều)</Text>
        {(classes.data ?? []).filter(row => row.subject_id === form.subjectId).map((row, i) => <AppButton key={`${row.course_class_id}:${i}`} title={`${row.course_class_id != null && form.classIds.includes(row.course_class_id) ? "✓ " : ""}${row.class_code ?? `Lớp #${row.course_class_id ?? "?"}`}${row.semester_name ? ` · ${row.semester_name}` : ""}`} variant="secondary" disabled={disabled || row.course_class_id == null} onPress={() => {
          const id = row.course_class_id!; edit({ classIds: form.classIds.includes(id) ? form.classIds.filter(v => v !== id) : [...form.classIds, id] });
        }} />)}
        {!(classes.data ?? []).some(row => row.subject_id === form.subjectId) && <Feedback tone="info" message="Chọn môn có lớp bạn đang phụ trách. API này mặc định lấy lớp trong học kỳ hiện tại." />}
        <Feedback tone="error" message={errors.class_ids ?? null} />
      </AppCard>
      <AppTextInput label="Tiêu đề (tùy chọn; bỏ trống để backend tự sinh)" value={form.title} editable={!disabled} onChangeText={title => edit({ title })} />
      <AppTextInput label="Số câu (tùy chọn; bỏ trống dùng cấu hình backend)" value={form.count} keyboardType="number-pad" editable={!disabled} error={errors.question_count} onChangeText={count => edit({ count })} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Switch accessibilityLabel="Cấu hình phân bổ độ khó" value={form.useDifficulty} disabled={disabled} onValueChange={useDifficulty => edit({ useDifficulty })} /><Text style={{ color: c.textPrimary, flex: 1 }}>Cấu hình tỷ lệ độ khó (tổng bằng 1)</Text></View>
      {form.useDifficulty && <AppCard>{([ ["easy", "Dễ"], ["medium", "Trung bình"], ["hard", "Khó"], ["unclassified", "Chưa phân loại"] ] as const).map(([field, label]) => <AppTextInput key={field} label={`${label} (0–1)`} value={form[field]} keyboardType="decimal-pad" editable={!disabled} error={errors[`difficulty_distribution.${field}`]} onChangeText={value => edit({ [field]: value })} />)}
        <Feedback tone="error" message={errors.difficulty_distribution ?? null} />
      </AppCard>}
      <AppCard><Text style={{ color: c.textPrimary, fontWeight: "600" }}>Trọng số chủ đề (tùy chọn)</Text>
        {form.topics.map((topic, i) => <View key={i} style={{ gap: 10 }}>
          <AppTextInput label={`Chủ đề ${i + 1}`} value={topic.name} editable={!disabled} onChangeText={name => edit({ topics: form.topics.map((t, j) => j === i ? { ...t, name } : t) })} />
          <AppTextInput label="Trọng số" value={topic.weight} keyboardType="decimal-pad" editable={!disabled} onChangeText={weight => edit({ topics: form.topics.map((t, j) => j === i ? { ...t, weight } : t) })} />
          <AppButton title="Bỏ chủ đề" variant="ghost" disabled={disabled} onPress={() => edit({ topics: form.topics.filter((_, j) => j !== i) })} />
        </View>)}
        <AppButton title="Thêm trọng số chủ đề" variant="secondary" disabled={disabled} onPress={() => edit({ topics: [...form.topics, { name: "", weight: "" }] })} />
      </AppCard>
      {([ ["shuffle", "Đảo phương án trả lời"], ["answerKey", "Kèm bảng đáp án trong cấu hình tạo đề"] ] as const).map(([field, label]) => <View key={field} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Switch accessibilityLabel={label} value={form[field]} disabled={disabled} onValueChange={value => edit({ [field]: value })} /><Text style={{ color: c.textPrimary, flex: 1 }}>{label}</Text></View>)}
      <Feedback tone="error" message={errors.form ?? (mutation.error ? examError(mutation.error) : null)} />
      {mutation.isSuccess && <Feedback tone="success" message="Server xác nhận đã tạo đề. Nếu không có ID trong phản hồi, hãy mở danh sách; không tạo lại ngay." />}
      {DEMO_MODE && <Feedback tone="info" message="Demo cho xem form, không tạo đề hoặc giả lập thành công." />}
      <AppButton icon="plus" title="Tạo đề thi" loading={mutation.isPending} disabled={DEMO_MODE || disabled || !!subjects.error || !!classes.error || classes.isFetching} onPress={submit} />
      <AppButton title="Đề thi của tôi" variant="secondary" onPress={() => router.replace("/question/exams")} />
    </>}
  </ScreenContainer>;
}
