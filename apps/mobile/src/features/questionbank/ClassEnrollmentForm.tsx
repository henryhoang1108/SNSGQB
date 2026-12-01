import { useRef, useState } from "react";
import { Text } from "react-native";
import { AppButton, AppCard, AppTextInput, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { enrollmentInput } from "./teaching-classes.model";
import { useAssignClassStudents } from "./teaching-classes.queries";
import { classWriteError } from "./teaching-classes.service";

export function ClassEnrollmentForm({ classId }: { classId: number }) {
  const { colors } = useAppTheme();
  const mutation = useAssignClassStudents(classId);
  const submitting = useRef(false);
  const [open, setOpen] = useState(false);
  const [codes, setCodes] = useState("");
  const [ids, setIds] = useState("");
  const [error, setError] = useState<string | null>(null);
  const result = mutation.data;

  function submit() {
    if (submitting.current) return;
    try {
      const input = enrollmentInput(codes, ids);
      setError(null);
      submitting.current = true;
      mutation.mutate(input, {
        onSuccess: data => {
          if (data.not_found_count === 0) { setCodes(""); setIds(""); }
        },
        onSettled: () => { submitting.current = false; },
      });
    } catch (e) { setError(classWriteError(e)); }
  }
  if (!open) return <AppButton title="Ghi danh sinh viên" icon="plus" onPress={() => setOpen(true)} />;
  return <AppCard>
    <AppTextInput label="Mã số sinh viên" placeholder="20230001, 20230002" multiline value={codes} editable={!mutation.isPending}
      onChangeText={value => { setCodes(value); setError(null); mutation.reset(); }} />
    <AppTextInput label="ID tài khoản sinh viên" placeholder="12, 15" multiline value={ids} editable={!mutation.isPending}
      onChangeText={value => { setIds(value); setError(null); mutation.reset(); }} />
    <Feedback tone="error" message={error ?? (mutation.error ? classWriteError(mutation.error) : null)} />
    {result && <>
      <Feedback message={[
        result.total_enrolled != null && `Đã thêm ${result.total_enrolled}`,
        result.already_enrolled_count != null && `Đã có trong lớp ${result.already_enrolled_count}`,
        result.not_found_count != null && `Không tìm thấy ${result.not_found_count}`,
      ].filter(Boolean).join(" · ") || "Đã ghi nhận yêu cầu ghi danh."} />
      {!!result.not_found_codes?.length && <Text selectable style={{ color: colors.textMuted }}>MSSV chưa tìm thấy · {result.not_found_codes.join(", ")}</Text>}
    </>}
    <AppButton title="Xác nhận ghi danh" loading={mutation.isPending} disabled={!codes.trim() && !ids.trim()} onPress={submit} />
    <AppButton title="Đóng biểu mẫu" variant="ghost" disabled={mutation.isPending} onPress={() => setOpen(false)} />
  </AppCard>;
}
