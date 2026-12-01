import { useState } from "react";
import { View } from "react-native";
import { AppButton, AppTextInput, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { filterSubjects } from "./model";
import { catalogErrorMessage, useSubjects } from "./queries";

export function SessionSearchFields({ label, maxLength, search, onSearch, subjectId, onSubject }: {
  label: string; maxLength: number; search: string; onSearch: (value: string) => void;
  subjectId?: number; onSubject: (value?: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [subjectSearch, setSubjectSearch] = useState("");
  const subjects = useSubjects(open || subjectId != null);
  const selected = subjects.data?.find(s => subjectId != null && s.subject_id === subjectId);
  const choices = filterSubjects(subjects.data ?? [], subjectSearch);
  function choose(value?: number) {
    onSubject(value); setOpen(false); setSubjectSearch("");
  }
  return <View style={{ gap: 8 }}>
    <AppTextInput label={label} value={search} maxLength={maxLength} onChangeText={onSearch} returnKeyType="search" />
    <AppButton title={selected?.name || (subjectId ? `Môn #${subjectId}` : "Tất cả môn học")} icon="book"
      variant="secondary" onPress={() => setOpen(!open)} />
    {open && <>
      <AppTextInput label="Tìm tên hoặc mã môn" value={subjectSearch} onChangeText={setSubjectSearch} />
      {subjectId != null && <AppButton title="Tất cả môn học" variant="ghost" onPress={() => choose()} />}
      {subjects.error ? <ErrorState message={catalogErrorMessage(subjects.error)} onRetry={() => void subjects.refetch()} />
        : subjects.isPending ? <LoadingState /> : choices.length ? choices.map((s, i) =>
          <AppButton key={s.subject_id ?? i} title={[s.code, s.name].filter(Boolean).join(" · ") || "Môn học"}
            selected={s.subject_id === subjectId} disabled={s.subject_id == null} variant="ghost" compact onPress={() => choose(s.subject_id)} />)
        : <EmptyState title="Không tìm thấy môn học" />}
    </>}
  </View>;
}
