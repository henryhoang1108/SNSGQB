import { ScrollView, View } from "react-native";
import { Chip, SearchField } from "@/components/Chip";
import { useSubjects } from "./queries";

/**
 * Search box plus a one-line, swipeable row of subject chips. Picking a subject is one tap
 * instead of opening a long list of buttons.
 */
export function SessionSearchFields({ label, maxLength, search, onSearch, subjectId, onSubject }: {
  label: string; maxLength: number; search: string; onSearch: (value: string) => void;
  subjectId?: number; onSubject: (value?: number) => void;
}) {
  const subjects = useSubjects(true);
  const list = (subjects.data ?? []).filter(s => s.subject_id != null);
  const selected = list.find(s => s.subject_id === subjectId);
  // Keep the chosen subject first so it stays visible without scrolling.
  const ordered = selected ? [selected, ...list.filter(s => s !== selected)] : list;
  return <View style={{ gap: 10 }}>
    <SearchField label={label} placeholder={label} value={search} maxLength={maxLength} onChangeText={onSearch} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
      <Chip title="Tất cả môn" selected={subjectId == null} onPress={() => onSubject(undefined)} />
      {subjectId != null && !selected && <Chip title={"Môn học"} selected onPress={() => onSubject(undefined)} />}
      {subjects.error && !list.length ? <Chip title="Tải lại danh sách môn" icon="refresh" onPress={() => void subjects.refetch()} />
        : subjects.isPending ? <Chip title="Đang tải môn học…" disabled onPress={() => undefined} />
        : ordered.map(s => <Chip key={s.subject_id} icon="book" title={[s.code, s.name].filter(Boolean).join(" · ") || "Môn học"} label={s.code || s.name || "Môn học"}
          selected={s.subject_id === subjectId} onPress={() => onSubject(s.subject_id === subjectId ? undefined : s.subject_id!)} />)}
    </ScrollView>
  </View>;
}
