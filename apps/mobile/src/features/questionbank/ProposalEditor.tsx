import { useState } from "react";
import { Alert, Pressable, Text, View, type ViewProps } from "react-native";
import type { StickyQuestion } from "@/components/StickyQuestionHeader";
import { AppButton, AppCard, AppTextInput, Feedback } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { ConfidenceInput, ProposalFields } from "./proposal.components";
import { difficultyLabels, newQuestion, questionDifficulty, type DraftQuestion, type Proposal } from "./proposal.model";
import { ProposalSection } from "./ProposalHeading";
import { QuestionImageControl } from "./QuestionImageControl";
import { QuestionOptionsEditor } from "./QuestionOptionsEditor";
import { QuestionTopicPicker } from "./QuestionTopicPicker";
import { scheduleLocalUndo } from "@/store/undo.store";

type Track = (index: number, item: StickyQuestion) => { onLayout: NonNullable<ViewProps["onLayout"]> };
export function ProposalEditor({ draft, subjectId, disabled, errors, edit, sourceLabel, onMediaBusyChange, track, focusIndex }: {
  track?: Track; focusIndex?: number;
  draft: Proposal; disabled: boolean; errors: Record<string, string>;
  subjectId?: number | null;
  edit: (fn: (draft: Proposal) => Proposal) => void;
  sourceLabel?: string;
  onMediaBusyChange?: (busy: boolean) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const mediaBusy = (value: boolean) => { setUploading(value); onMediaBusyChange?.(value); };
  const locked = disabled || uploading;
  return <>
    <ProposalFields draft={draft} disabled={locked} titleError={errors.title} onEdit={edit} sourceLabel={sourceLabel} />
    <ProposalSection title={`Câu hỏi · ${draft.questions.length}`} detail="Ít nhất 3 câu mỗi đề xuất. Có thể chọn nhiều đáp án đúng." icon="book" />
    <Feedback tone="error" message={errors.questions || null} />
    {draft.questions.map((q, i) => <ProposalQuestionCard key={i} track={track} defaultOpen={focusIndex != null ? i === focusIndex : undefined} question={q} subjectId={subjectId} index={i} disabled={locked} errors={errors} onMediaBusyChange={mediaBusy}
      update={fn => edit(d => ({ ...d, questions: d.questions.map((value, j) => j === i ? fn(value) : value) }))}
      remove={() => Alert.alert("Xóa câu hỏi?", "Nội dung câu này sẽ bị xóa khỏi bản nháp.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => removeQuestion(edit, q, i) }])} />)}
    <AppButton icon="plus" title="Thêm câu hỏi" variant="secondary" disabled={locked} onPress={() => edit(d => ({ ...d, questions: [...d.questions, newQuestion()] }))} />
  </>;
}

/** Remove a question from the draft, with "Hoàn tác" to put it back where it was and "Làm lại" to remove it again. */
function removeQuestion(edit: (fn: (d: Proposal) => Proposal) => void, removed: DraftQuestion, index: number) {
  const drop = () => edit(d => ({ ...d, questions: d.questions.filter(value => value !== removed) }));
  drop();
  scheduleLocalUndo({
    label: `Đã xóa câu ${index + 1}`,
    undo: () => edit(d => d.questions.includes(removed) ? d : { ...d, questions: [...d.questions.slice(0, index), removed, ...d.questions.slice(index)] }),
    redo: drop,
  });
}

export function ProposalQuestionCard({ question: q, subjectId, index: i, disabled, errors, update, remove, onMediaBusyChange, track, defaultOpen, removeLabel }: {
  track?: Track; defaultOpen?: boolean; removeLabel?: string;
  question: DraftQuestion; index: number; disabled: boolean; errors: Record<string, string>;
  subjectId?: number | null;
  update: (fn: (question: DraftQuestion) => DraftQuestion) => void; remove: () => void;
  onMediaBusyChange?: (busy: boolean) => void;
}) {
  const { colors: c } = useAppTheme();
  const [open, setOpen] = useState(defaultOpen ?? i === 0);
  // Keep validation failures visible even when a card was collapsed.
  const hasErrors = Object.keys(errors).some(key => key === `questions.${i}` || key.startsWith(`questions.${i}.`));
  const expanded = open || hasErrors;
  const change = (fn: (question: DraftQuestion) => DraftQuestion) => {
    // Editing clears parent errors; retain the open card and keyboard focus.
    if (!disabled) { setOpen(true); update(fn); }
  };
  return <AppCard style={{ padding: 18, gap: 18, ...(hasErrors ? { borderColor: c.danger } : {}) }}
    {...(expanded ? track?.(i, { number: i + 1, detail: q.content.trim() ? undefined : "Chưa có nội dung", content: q.content.trim() || null }) : undefined)}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Câu ${i + 1}: ${expanded ? "Thu gọn" : "Mở nội dung"}`} accessibilityState={{ expanded }}
        onPress={() => setOpen(value => !value)} style={{ flex: 1, minHeight: 48, flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ width: 40, height: 44, borderRadius: 14, backgroundColor: c.primarySoft, justifyContent: "center", alignItems: "center" }}><Text style={{ color: c.primaryDark, fontSize: 18, fontWeight: "700" }}>{String(i + 1).padStart(2, "0")}</Text></View>
        <View style={{ flex: 1, gap: 4 }}><Text style={{ fontSize: 16, fontWeight: "600", color: c.textPrimary }}>Câu {i + 1}</Text><Text numberOfLines={1} style={{ color: hasErrors ? c.danger : c.textMuted, fontSize: 12 }}>{hasErrors ? "Cần kiểm tra lại nội dung" : q.content.trim() || "Nhập nội dung câu hỏi"}</Text></View>
        <View style={{ transform: [{ rotate: expanded ? "90deg" : "0deg" }] }}><Icon name="chevron" size={15} color={c.textMuted} /></View>
      </Pressable>
      <AppButton compact iconOnly icon="trash" title={removeLabel ?? `Xóa câu hỏi ${i + 1}`} variant="ghost" disabled={disabled} onPress={remove} />
    </View>
    {expanded && <>
      {subjectId != null && <QuestionTopicPicker subjectId={subjectId} value={q.topic_id}
        savedName={q.originalTopic?.id === q.topic_id ? q.originalTopic?.name : undefined}
        disabled={disabled} onChange={topic_id => change(v => ({ ...v, topic_id }))} />}
      <AppTextInput label="Nội dung *" placeholder="Nhập câu hỏi của bạn…" style={{ minHeight: 110 }} multiline value={q.content} error={errors[`questions.${i}.content`]} editable={!disabled} onChangeText={content => change(v => ({ ...v, content }))} />
      <QuestionImageControl disabled={disabled} urls={q.media_urls ?? []} onBusyChange={onMediaBusyChange} onChange={media_urls => change(v => ({ ...v, media_urls }))} />
      <QuestionOptionsEditor options={q.options} questionIndex={i} disabled={disabled} errors={errors} onMediaBusyChange={onMediaBusyChange}
        onChange={edit => change(v => ({ ...v, options: edit(v.options) }))} />
      <AppTextInput label="Giải thích (tùy chọn)" placeholder="Vì sao đáp án này đúng?" multiline value={q.explanation} editable={!disabled} onChangeText={explanation => change(v => ({ ...v, explanation }))} />
      <ConfidenceInput value={q.confidence} disabled={disabled} error={errors[`questions.${i}.confidence`]} onChange={confidence => change(v => ({ ...v, confidence }))} />
      <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>Độ khó</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {questionDifficulty.options.map(level => <AppButton key={level} compact title={difficultyLabels[level]}
          selected={(q.difficulty ?? "UNCLASSIFIED") === level} variant="secondary" disabled={disabled}
          onPress={() => change(v => ({ ...v, difficulty: level }))} />)}
      </View>
      <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>Nguồn câu hỏi</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {([false, true] as const).map(ai => <AppButton key={String(ai)} compact icon={ai ? "sparkle" : "edit"} title={ai ? "Có dùng AI" : "Tự biên soạn"} selected={q.llm_generated === ai} variant={q.llm_generated === ai ? "primary" : "secondary"} disabled={disabled} onPress={() => change(v => ({ ...v, llm_generated: ai }))} />)}
      </View>
    </>}
  </AppCard>;
}
