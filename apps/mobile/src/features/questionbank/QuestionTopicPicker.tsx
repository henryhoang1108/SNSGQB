import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton, ErrorState, LoadingState } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { catalogErrorMessage } from "./queries";
import type { Topic } from "./topics";
import { useSubjectTopics } from "./topics.queries";

export function QuestionTopicPicker({ subjectId, value, savedName, disabled, onChange }: {
  subjectId: number; value?: number; savedName?: string; disabled: boolean; onChange: (id?: number) => void;
}) {
  const { colors, typography } = useAppTheme();
  const [open, setOpen] = useState(false);
  const catalog = useSubjectTopics(open || value != null ? subjectId : null);
  const choices = (catalog.error ? [] : catalog.data ?? []).filter((item): item is Topic & { id: number; name: string } =>
    item.id != null && !!item.name);
  const label = choices.find(item => item.id === value)?.name ?? savedName;
  function select(id?: number) {
    onChange(id);
    setOpen(false);
  }
  return <View style={{ gap: 8 }}>
    <Text style={{ ...typography.caption, color: colors.textPrimary }}>Chủ đề (tùy chọn)</Text>
    <AppButton title={value == null ? "Chọn chủ đề" : label ?? `Chủ đề #${value}`} variant="secondary"
      disabled={disabled} onPress={() => setOpen(!open)} />
    {open && <>
      {catalog.isPending ? <LoadingState /> : catalog.error
        ? <ErrorState message={catalogErrorMessage(catalog.error)} onRetry={() => void catalog.refetch()} />
        : choices.length ? choices.map(item =>
          <AppButton key={item.id} title={item.name} compact variant="ghost" selected={item.id === value}
            disabled={disabled} onPress={() => select(item.id)} />)
        : <Text style={{ color: colors.textMuted }}>Môn này chưa có chủ đề để chọn.</Text>}
      {value != null && <AppButton title="Gỡ chủ đề" variant="secondary" disabled={disabled} onPress={() => select()} />}
    </>}
  </View>;
}
