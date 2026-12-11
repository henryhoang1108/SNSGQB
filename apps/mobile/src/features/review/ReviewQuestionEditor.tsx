import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton, AppCard, AppTextInput, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionDifficulty, difficultyLabels } from "@/features/questionbank/proposal.model";
import { QuestionOptionsEditor } from "@/features/questionbank/QuestionOptionsEditor";
import { QuestionTopicPicker } from "@/features/questionbank/QuestionTopicPicker";
import { changedReviewFields, editSchema, reviewDraft, type ReviewEdit, type ReviewQuestion } from "./model";
import { confirmDiscardChanges } from "@/hooks/useUnsavedChanges";

export function ReviewQuestionEditor({ question, index, subjectId, disabled, onSave, onCancel }: {
  question: ReviewQuestion; index: number; subjectId?: number | null; disabled: boolean;
  onSave: (changes: ReviewEdit) => void; onCancel: () => void;
}) {
  const { colors } = useAppTheme();
  const [initial] = useState(() => reviewDraft(question));
  const [draft, setDraft] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = disabled || uploading;
  const changes = changedReviewFields(initial, draft);
  function save() {
    const result = editSchema.safeParse(changes);
    if (!result.success) { setError(result.error.issues[0]?.message ?? "Kiểm tra lại nội dung chỉnh sửa."); return; }
    setError(null);
    onSave(result.data);
  }
  return <AppCard>
    <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>Biên tập câu {index + 1}</Text>
    <AppTextInput label="Nội dung câu hỏi" multiline editable={!locked} value={draft.content}
      onChangeText={content => setDraft(d => ({ ...d, content }))} />
    {draft.options && <QuestionOptionsEditor questionIndex={index} options={draft.options} disabled={locked}
      onMediaBusyChange={setUploading} onChange={edit => setDraft(d => ({ ...d, options: edit(d.options!) }))} />}
    <AppTextInput label="Lời giải" multiline editable={!locked} value={draft.explanation}
      onChangeText={explanation => setDraft(d => ({ ...d, explanation }))} />
    {subjectId != null && <QuestionTopicPicker subjectId={subjectId} value={draft.topic_id} disabled={locked}
      savedName={draft.topic_id === question.topic_id ? question.topic_name ?? undefined : undefined}
      onChange={topic_id => setDraft(d => ({ ...d, topic_id }))} />}
    <Text style={{ color: colors.textPrimary }}>Độ khó</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {questionDifficulty.options.map(value => <AppButton key={value} title={difficultyLabels[value]} compact variant="secondary"
        selected={value === draft.difficulty} disabled={locked} onPress={() => setDraft(d => ({ ...d, difficulty: value }))} />)}
    </View>
    <Text style={{ color: colors.textPrimary }}>Quyết định sau khi lưu</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {([[undefined, "Giữ quyết định"], [true, "Phê duyệt"], [false, "Chuyển về chờ"]] as const).map(([value, title]) =>
        <AppButton key={title} title={title} compact variant="secondary" selected={draft.auto_approve === value}
          disabled={locked} onPress={() => setDraft(d => ({ ...d, auto_approve: value }))} />)}
    </View>
    <Feedback tone="error" message={error} />
    <AppButton title="Lưu chỉnh sửa" disabled={locked || !Object.keys(changes).length} onPress={save} />
    <AppButton title="Hủy chỉnh sửa" variant="ghost" disabled={locked} onPress={() => confirmDiscardChanges(Object.keys(changes).length > 0, onCancel)} />
  </AppCard>;
}
