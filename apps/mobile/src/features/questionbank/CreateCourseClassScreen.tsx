import { useRef, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { AppButton, AppCard, AppTextInput, Feedback, ScreenContainer } from "@/components/ui";
import { CatalogList } from "./components";
import { filterSubjects } from "./model";
import { useSubjects } from "./queries";
import { createClassSchema, parseIdInput } from "./teaching-classes.model";
import { useCreateTeachingClass } from "./teaching-classes.queries";
import { classWriteError } from "./teaching-classes.service";

export default function CreateCourseClassScreen() {
  const subjects = useSubjects();
  const mutation = useCreateTeachingClass();
  const saving = useRef(false);
  const [code, setCode] = useState("");
  const [semester, setSemester] = useState("");
  const [subjectId, setSubjectId] = useState<number>();
  const [search, setSearch] = useState("");
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const available = canDisplayCachedRead(subjects.error) ? subjects.data ?? [] : [];
  const subject = available.find(item => subjectId != null && item.subject_id === subjectId);

  function save() {
    if (saving.current || !subject || subjects.error) return;
    try {
      const input = createClassSchema.parse({ class_code: code, subject_id: subjectId,
        ...(semester.trim() && { semester_id: parseIdInput(semester) }) });
      saving.current = true;
      setError(null);
      mutation.mutate(input, {
        onSuccess: item => item.course_class_id == null ? router.replace("/question/course-classes")
          : router.replace({ pathname: "/question/course-classes/[classId]", params: { classId: String(item.course_class_id) } }),
        onSettled: () => { saving.current = false; },
      });
    } catch (e) { setError(classWriteError(e)); }
  }
  if (choosing) return <CatalogList query={subjects} items={filterSubjects(available, search)} emptyTitle="Không tìm thấy môn học"
    header={<View style={{ gap: 8 }}><AppTextInput label="Tìm tên hoặc mã môn" value={search} onChangeText={setSearch} />
      <AppButton title="Quay lại biểu mẫu" variant="ghost" onPress={() => setChoosing(false)} /></View>}
    itemKey={(item, index) => String(item.subject_id ?? `subject-${index}`)}
    renderItem={item => <AppButton variant="secondary" selected={subjectId != null && item.subject_id === subjectId}
      title={[item.code, item.name].filter(Boolean).join(" · ") || "Môn học"} disabled={item.subject_id == null || !!subjects.error}
      onPress={() => { setSubjectId(item.subject_id); setChoosing(false); }} />} />;
  return <ScreenContainer><AppCard>
    <AppTextInput label="Mã lớp học phần" value={code} maxLength={50} autoCapitalize="characters" editable={!mutation.isPending}
      onChangeText={value => { setCode(value); setError(null); }} />
    <AppButton title={subject ? [subject.code, subject.name].filter(Boolean).join(" · ") || `Môn #${subjectId}` : "Chọn môn học"}
      icon="book" variant="secondary" disabled={mutation.isPending} onPress={() => setChoosing(true)} />
    <AppTextInput label="ID học kỳ (tùy chọn)" placeholder="Để trống để dùng học kỳ đang mở" keyboardType="number-pad"
      value={semester} editable={!mutation.isPending} onChangeText={value => { setSemester(value); setError(null); }} />
    <Feedback tone="error" message={error ?? (mutation.error ? classWriteError(mutation.error) : null)} />
    <AppButton title="Tạo lớp" icon="plus" loading={mutation.isPending} disabled={!subject || !!subjects.error || !code.trim()} onPress={save} />
  </AppCard></ScreenContainer>;
}
