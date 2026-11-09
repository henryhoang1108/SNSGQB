import { Alert, Switch, Text, View } from "react-native";
import { AppButton, AppCard, AppTextInput, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { ConfidenceInput, ProposalFields } from "./proposal.components";
import { newQuestion, type Proposal } from "./proposal.model";
export function ProposalEditor({ draft, disabled, errors, edit, showSource = true }: {
  draft: Proposal; disabled: boolean; errors: Record<string, string>;
  edit: (fn: (draft: Proposal) => Proposal) => void;
  showSource?: boolean;
}) {
  const { colors: c, typography } = useAppTheme();
  const heading = (s: string) => <Text style={{ ...typography.subheading, color: c.textPrimary }}>{s}</Text>;
  return <>
    <ProposalFields draft={draft} disabled={disabled} titleError={errors.title} onEdit={edit} showSource={showSource} />
    <Feedback tone="error" message={errors.questions || null} />
    {draft.questions.map((q, i) => <AppCard key={i}>
      {heading(`Câu ${i + 1}`)}
      {q.media_urls?.map((url, mi) => <Text key={mi} style={{ color: c.textMuted, fontSize: 12 }}>Ảnh đính kèm được giữ: {url}</Text>)}
      <AppTextInput label="Nội dung *" multiline value={q.content} error={errors[`questions.${i}.content`]} editable={!disabled} onChangeText={content => edit(d => ({ ...d, questions: d.questions.map((v, j) => j === i ? { ...v, content } : v) }))} />
      {q.options.map((o, oi) => <View key={oi} style={{ gap: 8 }}>
        {o.media_url && <Text style={{ color: c.textMuted, fontSize: 12 }}>Ảnh phương án được giữ: {o.media_url}</Text>}
        <AppTextInput label={`Ký hiệu phương án ${oi + 1}`} value={o.key} editable={!disabled} error={errors[`questions.${i}.options.${oi}.key`]} onChangeText={key => edit(d => ({ ...d, questions: d.questions.map((v, j) => j === i ? { ...v, options: v.options.map((a, k) => k === oi ? { ...a, key } : a) } : v) }))} />
        <AppTextInput label="Nội dung phương án *" multiline value={o.text} error={errors[`questions.${i}.options.${oi}.text`]} editable={!disabled} onChangeText={text => edit(d => ({ ...d, questions: d.questions.map((v, j) => j === i ? { ...v, options: v.options.map((a, k) => k === oi ? { ...a, text } : a) } : v) }))} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Switch accessibilityLabel={`Câu ${i + 1}, phương án ${oi + 1} đúng`} disabled={disabled} value={o.is_correct} onValueChange={is_correct => edit(d => ({ ...d, questions: d.questions.map((v, j) => j === i ? { ...v, options: v.options.map((a, k) => k === oi ? { ...a, is_correct } : a) } : v) }))} /><Text style={{ color: c.textPrimary }}>Đáp án đúng</Text></View>
        <AppButton title="Xóa phương án" variant="ghost" disabled={disabled} onPress={() => edit(d => ({ ...d, questions: d.questions.map((v, j) => j === i ? { ...v, options: v.options.filter((_, k) => k !== oi) } : v) }))} />
      </View>)}
      <Feedback tone="error" message={errors[`questions.${i}.options`] || null} />
      <AppButton title="Thêm phương án" variant="secondary" disabled={disabled} onPress={() => edit(d => ({ ...d, questions: d.questions.map((v, j) => j === i ? { ...v, options: [...v.options, { key: "", text: "", is_correct: false }] } : v) }))} />
      <AppTextInput label="Giải thích (tùy chọn)" multiline value={q.explanation} editable={!disabled} onChangeText={explanation => edit(d => ({ ...d, questions: d.questions.map((v, j) => j === i ? { ...v, explanation } : v) }))} />
      <ConfidenceInput value={q.confidence} disabled={disabled} error={errors[`questions.${i}.confidence`]} onChange={confidence => edit(d => ({ ...d, questions: d.questions.map((v, j) => j === i ? { ...v, confidence } : v) }))} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Switch accessibilityLabel={`Câu ${i + 1} do AI tạo`} disabled={disabled} value={q.llm_generated} onValueChange={llm_generated => edit(d => ({ ...d, questions: d.questions.map((v, j) => j === i ? { ...v, llm_generated } : v) }))} /><Text style={{ color: c.textPrimary }}>Do AI/LLM tạo</Text></View>
      <AppButton title="Xóa câu hỏi" variant="danger" disabled={disabled} onPress={() => Alert.alert("Xóa câu hỏi?", "Nội dung câu này sẽ bị xóa khỏi bản nháp.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => edit(d => ({ ...d, questions: d.questions.filter((_, j) => j !== i) })) }])} />
    </AppCard>)}
    <AppButton title="Thêm câu hỏi" variant="secondary" disabled={disabled} onPress={() => edit(d => ({ ...d, questions: [...d.questions, newQuestion()] }))} />
  </>;
}
