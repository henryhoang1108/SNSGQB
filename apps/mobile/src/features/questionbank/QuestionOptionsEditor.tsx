import { Alert, Pressable, Text, View } from "react-native";
import { AppButton, AppTextInput, Feedback } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { scheduleLocalUndo } from "@/store/undo.store";
import { QuestionImageControl } from "./QuestionImageControl";
import type { DraftQuestion } from "./proposal.model";

type Options = DraftQuestion["options"];
export function QuestionOptionsEditor({ options, questionIndex: i, disabled, errors = {}, onChange, onMediaBusyChange }: {
  options: Options; questionIndex: number; disabled: boolean; errors?: Record<string, string>;
  onChange: (edit: (options: Options) => Options) => void; onMediaBusyChange?: (busy: boolean) => void;
}) {
  const { colors: c } = useAppTheme();
  return <>
    <Text style={{ fontSize: 12, fontWeight: "600", letterSpacing: 1, color: c.textMuted }}>PHƯƠNG ÁN TRẢ LỜI</Text>
    {options.map((o, oi) => <View key={oi} style={{ gap: 12, padding: 13, borderRadius: 20, backgroundColor: o.is_correct ? c.primarySoft : c.surfaceMuted, borderWidth: 1, borderColor: o.is_correct ? c.primary : c.divider }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 70 }}><AppTextInput label="Ký hiệu" accessibilityLabel={`Ký hiệu phương án ${oi + 1}`} value={o.key} editable={!disabled} error={errors[`questions.${i}.options.${oi}.key`]} onChangeText={key => onChange(opts => opts.map((a, k) => k === oi ? { ...a, key } : a))} /></View>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={`Câu ${i + 1}, phương án ${oi + 1} đúng`} accessibilityState={{ checked: o.is_correct, disabled }} disabled={disabled}
          onPress={() => onChange(opts => opts.map((a, k) => k === oi ? { ...a, is_correct: !a.is_correct } : a))}
          style={{ flex: 1, minHeight: 48, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "flex-end" }}>
          <View style={{ height: 23, width: 23, borderRadius: 8, borderWidth: 1, borderColor: c.primaryDark, backgroundColor: o.is_correct ? c.primary : c.surface, alignItems: "center", justifyContent: "center" }}>{o.is_correct && <Icon name="check" size={15} color={c.textOnPrimary} />}</View>
          <Text style={{ flexShrink: 1, color: c.textPrimary, fontSize: 12 }}>Đáp án đúng</Text>
        </Pressable>
        <AppButton compact iconOnly icon="close" title={`Xóa phương án ${oi + 1}`} variant="ghost" disabled={disabled} onPress={() => {
          const drop = () => onChange(opts => opts.filter(value => value !== o));
          if (!o.text.trim() && !o.media_url && o.media_id == null && !o.is_correct) { drop(); return; }
          const remove = () => {
            drop();
            scheduleLocalUndo({
              label: `Đã xóa phương án ${o.key.trim() || oi + 1}`,
              undo: () => onChange(opts => opts.includes(o) ? opts : [...opts.slice(0, oi), o, ...opts.slice(oi)]),
              redo: drop,
            });
          };
          Alert.alert("Xóa phương án?", "Nội dung và ảnh của phương án này sẽ bị bỏ.", [
            { text: "Giữ lại", style: "cancel" },
            { text: "Xóa", style: "destructive", onPress: remove },
          ]);
        }} />
      </View>
      <AppTextInput label="Nội dung phương án" placeholder="Nhập phương án trả lời…" multiline value={o.text} error={errors[`questions.${i}.options.${oi}.text`]} editable={!disabled} onChangeText={text => onChange(opts => opts.map((a, k) => k === oi ? { ...a, text } : a))} />
      <QuestionImageControl disabled={disabled} optionNumber={oi + 1} urls={o.media_url ? [o.media_url] : []} mediaId={o.media_id}
        onBusyChange={onMediaBusyChange} onChange={urls => onChange(opts => opts.map((a, k) => k === oi ? { ...a, media_url: urls[0], media_id: undefined } : a))} />
    </View>)}
    <Feedback tone="error" message={errors[`questions.${i}.options`] || null} />
    <AppButton compact icon="plus" title="Thêm phương án" variant="secondary" disabled={disabled} onPress={() => onChange(opts => [...opts, { key: "", text: "", is_correct: false }])} />
  </>;
}
