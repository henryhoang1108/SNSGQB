import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { AppButton, AppCard, AppTextInput, Feedback } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { ConfidenceInput, ProposalFields } from "./proposal.components";
import { newQuestion, type DraftQuestion, type Proposal } from "./proposal.model";
import { ProposalSection } from "./ProposalHeading";
import { QuestionImageControl } from "./QuestionImageControl";

export function ProposalEditor({ draft, disabled, errors, edit, showSource = true, onMediaBusyChange }: {
  draft: Proposal; disabled: boolean; errors: Record<string, string>;
  edit: (fn: (draft: Proposal) => Proposal) => void;
  showSource?: boolean;
  onMediaBusyChange?: (busy: boolean) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const mediaBusy = (value: boolean) => { setUploading(value); onMediaBusyChange?.(value); };
  const locked = disabled || uploading;
  return <>
    <ProposalFields draft={draft} disabled={locked} titleError={errors.title} onEdit={edit} showSource={showSource} />
    <ProposalSection title={`Câu hỏi · ${draft.questions.length}`} detail="Ít nhất 3 câu mỗi phiên. Có thể chọn nhiều đáp án đúng." icon="book" />
    <Feedback tone="error" message={errors.questions || null} />
    {draft.questions.map((q, i) => <ProposalQuestionCard key={i} question={q} index={i} disabled={locked} errors={errors} onMediaBusyChange={mediaBusy}
      update={fn => edit(d => ({ ...d, questions: d.questions.map((value, j) => j === i ? fn(value) : value) }))}
      remove={() => Alert.alert("Xóa câu hỏi?", "Nội dung câu này sẽ bị xóa khỏi bản nháp.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => edit(d => ({ ...d, questions: d.questions.filter((_, j) => j !== i) })) }])} />)}
    <AppButton icon="plus" title="Thêm câu hỏi" variant="secondary" disabled={locked} onPress={() => edit(d => ({ ...d, questions: [...d.questions, newQuestion()] }))} />
  </>;
}

export function ProposalQuestionCard({ question: q, index: i, disabled, errors, update, remove, onMediaBusyChange }: {
  question: DraftQuestion; index: number; disabled: boolean; errors: Record<string, string>;
  update: (fn: (question: DraftQuestion) => DraftQuestion) => void; remove: () => void;
  onMediaBusyChange?: (busy: boolean) => void;
}) {
  const { colors: c } = useAppTheme();
  const [open, setOpen] = useState(i === 0);
  // Keep validation failures visible even when a card was collapsed.
  const hasErrors = Object.keys(errors).some(key => key === `questions.${i}` || key.startsWith(`questions.${i}.`));
  const expanded = open || hasErrors;
  const change = (fn: (question: DraftQuestion) => DraftQuestion) => {
    // Editing clears parent errors; retain the open card and keyboard focus.
    if (!disabled) { setOpen(true); update(fn); }
  };
  return <AppCard style={{ padding: 18, gap: 18, ...(hasErrors ? { borderColor: c.danger } : {}) }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Câu ${i + 1}: ${expanded ? "Thu gọn" : "Mở nội dung"}`} accessibilityState={{ expanded }}
        onPress={() => setOpen(value => !value)} style={{ flex: 1, minHeight: 48, flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ width: 40, height: 44, borderRadius: 14, backgroundColor: c.primarySoft, justifyContent: "center", alignItems: "center" }}><Text style={{ color: c.primaryDark, fontSize: 18, fontWeight: "700" }}>{String(i + 1).padStart(2, "0")}</Text></View>
        <View style={{ flex: 1, gap: 4 }}><Text style={{ fontSize: 16, fontWeight: "600", color: c.textPrimary }}>Câu {i + 1}</Text><Text numberOfLines={1} style={{ color: hasErrors ? c.danger : c.textMuted, fontSize: 12 }}>{hasErrors ? "Cần kiểm tra lại nội dung" : q.content.trim() || "Nhập nội dung câu hỏi"}</Text></View>
        <View style={{ transform: [{ rotate: expanded ? "90deg" : "0deg" }] }}><Icon name="chevron" size={15} color={c.textMuted} /></View>
      </Pressable>
      <AppButton compact iconOnly icon="trash" title={`Xóa câu hỏi ${i + 1}`} variant="ghost" disabled={disabled} onPress={remove} />
    </View>
    {expanded && <>
      <AppTextInput label="Nội dung *" placeholder="Nhập câu hỏi của bạn…" style={{ minHeight: 110 }} multiline value={q.content} error={errors[`questions.${i}.content`]} editable={!disabled} onChangeText={content => change(v => ({ ...v, content }))} />
      <QuestionImageControl disabled={disabled} urls={q.media_urls ?? []} onBusyChange={onMediaBusyChange} onChange={media_urls => change(v => ({ ...v, media_urls }))} />
      <Text style={{ fontSize: 12, fontWeight: "600", letterSpacing: 1, color: c.textMuted }}>PHƯƠNG ÁN TRẢ LỜI</Text>
      {q.options.map((o, oi) => <View key={oi} style={{ gap: 12, padding: 13, borderRadius: 20, backgroundColor: o.is_correct ? c.primarySoft : c.surfaceMuted, borderWidth: 1, borderColor: o.is_correct ? c.primary : c.divider }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 70 }}><AppTextInput label="Ký hiệu" accessibilityLabel={`Ký hiệu phương án ${oi + 1}`} value={o.key} editable={!disabled} error={errors[`questions.${i}.options.${oi}.key`]} onChangeText={key => change(v => ({ ...v, options: v.options.map((a, k) => k === oi ? { ...a, key } : a) }))} /></View>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={`Câu ${i + 1}, phương án ${oi + 1} đúng`} accessibilityState={{ checked: o.is_correct, disabled }} disabled={disabled}
            onPress={() => change(v => ({ ...v, options: v.options.map((a, k) => k === oi ? { ...a, is_correct: !a.is_correct } : a) }))}
            style={{ flex: 1, minHeight: 48, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "flex-end" }}>
            <View style={{ height: 23, width: 23, borderRadius: 8, borderWidth: 1, borderColor: c.primaryDark, backgroundColor: o.is_correct ? c.primary : c.surface, alignItems: "center", justifyContent: "center" }}>{o.is_correct && <Icon name="check" size={15} color={c.textOnPrimary} />}</View>
            <Text style={{ flexShrink: 1, color: c.textPrimary, fontSize: 12 }}>Đáp án đúng</Text>
          </Pressable>
          <AppButton compact iconOnly icon="close" title={`Xóa phương án ${oi + 1}`} variant="ghost" disabled={disabled} onPress={() => change(v => ({ ...v, options: v.options.filter((_, k) => k !== oi) }))} />
        </View>
        {o.media_url && <Text style={{ color: c.textMuted, fontSize: 12 }}>Ảnh phương án được giữ: {o.media_url}</Text>}
        <AppTextInput label="Nội dung phương án *" placeholder="Nhập phương án trả lời…" multiline value={o.text} error={errors[`questions.${i}.options.${oi}.text`]} editable={!disabled} onChangeText={text => change(v => ({ ...v, options: v.options.map((a, k) => k === oi ? { ...a, text } : a) }))} />
      </View>)}
      <Feedback tone="error" message={errors[`questions.${i}.options`] || null} />
      <AppButton compact icon="plus" title="Thêm phương án" variant="secondary" disabled={disabled} onPress={() => change(v => ({ ...v, options: [...v.options, { key: "", text: "", is_correct: false }] }))} />
      <AppTextInput label="Giải thích (tùy chọn)" placeholder="Vì sao đáp án này đúng?" multiline value={q.explanation} editable={!disabled} onChangeText={explanation => change(v => ({ ...v, explanation }))} />
      <ConfidenceInput value={q.confidence} disabled={disabled} error={errors[`questions.${i}.confidence`]} onChange={confidence => change(v => ({ ...v, confidence }))} />
      <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>Nguồn câu hỏi</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {([false, true] as const).map(ai => <AppButton key={String(ai)} compact icon={ai ? "sparkle" : "edit"} title={ai ? "Có dùng AI" : "Tự biên soạn"} selected={q.llm_generated === ai} variant={q.llm_generated === ai ? "primary" : "secondary"} disabled={disabled} onPress={() => change(v => ({ ...v, llm_generated: ai }))} />)}
      </View>
    </>}
  </AppCard>;
}
