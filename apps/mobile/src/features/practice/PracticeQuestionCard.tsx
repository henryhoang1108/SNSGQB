import { TargetReactions } from "@/features/social/TargetReactions";
import { CommentsButton } from "@/features/social/CommentsButton";
import { memo } from "react";
import { Pressable, Text, View } from "react-native";
import { AppCard, Feedback } from "@/components/ui";
import { haptics } from "@/utils/haptics";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { correctKeys, type PracticeQuestion, visibleResult } from "./model";
import { usePracticeState } from "./practice.store";
import { Explanation } from "./components";
import { ExpandableText } from "@/components/ExpandableText";
import { ZoomImage } from "@/components/ZoomImage";
import QuestionExtras from "./QuestionExtras";

export type OptionTone = "correct" | "wrong" | "chosen" | "idle" | "muted";
/** After grading: the right options turn green, a wrong pick turns red, everything else fades. */
export function optionTone(key: string | null | undefined, chosen: boolean, graded: boolean, correct: string[]): OptionTone {
  if (!graded) return chosen ? "chosen" : "idle";
  if (key && correct.includes(key)) return "correct";
  return chosen ? "wrong" : "muted";
}

export default function PracticeQuestionCard({ owner, sessionId, question, locked = false, number, onStemLayout }: { owner: string; sessionId: number; question: PracticeQuestion; locked?: boolean; number?: number;
  /** Bottom edge of the question text inside the card, so the screen knows when it has scrolled away. */
  onStemLayout?: (bottom: number) => void }) {
  const { colors: c } = useAppTheme();
  const key = `${sessionId}:${question.question_id}`;
  // Read only this question's answer, so picking an option elsewhere does not redraw every card.
  const answer = usePracticeState(s => s.owner === owner ? s.answers[key] : undefined);
  const change = usePracticeState(s => s.change);
  const versionMatches = answer?.version === question.updated_at;
  const history = question.my_interaction?.answered === true ? question.hidden_fields : undefined;
  const selected = versionMatches ? answer?.selected ?? [] : [];
  const result = visibleResult(question, versionMatches ? answer?.result : undefined);
  const answered = question.my_interaction?.answered === true || answer?.blocked === "answered";
  const disabled = locked || answered || !!answer?.blocked || question.my_interaction?.answered !== false || question.question_id == null;
  const optionKeys = question.options?.map(o => o.key).filter((v): v is string => !!v) ?? [];
  const invalidKeys = !question.options?.length || optionKeys.length !== question.options.length || new Set(optionKeys).size !== optionKeys.length;
  const correct = correctKeys(result?.correct_answer);
  const graded = answered && correct.length > 0;
  const verdict = result?.is_correct;
  const chip = answered
    ? verdict === true ? { label: "Đúng", icon: "check" as const, fg: c.success, bg: c.success + "1F" }
      : verdict === false ? { label: "Sai", icon: "close" as const, fg: c.danger, bg: c.dangerSurface }
      : { label: "Đã nộp", icon: "check" as const, fg: c.primaryDark, bg: c.primarySoft }
    : question.my_interaction?.answered !== false ? { label: "Cần tải lại", icon: "info" as const, fg: c.textMuted, bg: c.surfaceMuted }
    : selected.length ? { label: `Đã chọn ${selected.join(", ")}`, icon: "edit" as const, fg: c.primaryDark, bg: c.primarySoft }
    : { label: "Chưa chọn", icon: "edit" as const, fg: c.textMuted, bg: c.surfaceMuted };
  const tint = verdict === true ? c.success : verdict === false ? c.danger : answered || selected.length ? c.primaryDark : c.divider;
  return <AppCard style={{ padding: 18, paddingLeft: 22, gap: 16, borderRadius: 24, overflow: "hidden" }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, backgroundColor: tint }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        {number != null && <View style={{ width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: answered ? tint : c.surfaceMuted }}>
          <Text style={{ color: answered ? c.onHero : c.textPrimary, fontSize: 14, fontWeight: "800" }}>{number}</Text>
        </View>}
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={{ color: c.textPrimary, fontSize: 13, fontWeight: "700" }}>{number != null ? `Câu ${number}` : "Câu hỏi"}</Text>
          {!!question.question_code && <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 11 }}>{question.question_code}</Text>}
        </View>
        <View accessible accessibilityLabel={answered ? `Đã nộp. ${chip.label}` : question.my_interaction?.answered === false ? "Chưa nộp, có thể chọn một hoặc nhiều phương án" : "Chưa xác định trạng thái trả lời"}
          style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 24, borderRadius: 12, backgroundColor: chip.bg }}>
          <Icon name={chip.icon} size={12} color={chip.fg} />
          <Text style={{ color: chip.fg, fontSize: 11, fontWeight: "700" }}>{chip.label}</Text>
        </View>
      </View>
      {question.my_interaction?.answered !== false && !answered && <Feedback tone="info" message="Chưa xác định trạng thái trả lời. Kéo xuống để tải lại." />}
      <View onLayout={onStemLayout ? event => onStemLayout(event.nativeEvent.layout.y + event.nativeEvent.layout.height) : undefined} style={{ gap: 12 }}>
        <ExpandableText text={question.content ?? "Chưa có nội dung câu hỏi"} lines={7} style={{ color: c.textPrimary, fontSize: 18, lineHeight: 28, fontWeight: "600", letterSpacing: -0.2 }} />
        {!!question.image_urls?.length && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {question.image_urls.map((uri, i) => <View key={i} style={{ flexGrow: 1, flexBasis: question.image_urls!.length > 1 ? "45%" : "100%" }}><ZoomImage uri={uri} height={question.image_urls!.length > 1 ? 120 : 170} label="Ảnh minh họa câu hỏi" /></View>)}
        </View>}
      </View>
      {question.options?.map((option, i) => {
        const checked = history?.selected_options
          ? !history.question_updated_since_answer && history.selected_options.some(o => o.key === option.key)
          : !!option.key && selected.includes(option.key);
        const tone = optionTone(option.key, checked, graded, correct);
        const palette = {
          correct: { bg: c.success + "1F", border: c.success, badge: c.success, badgeFg: c.onHero },
          wrong: { bg: c.dangerSurface, border: c.danger, badge: c.danger, badgeFg: c.onHero },
          chosen: { bg: c.primarySoft, border: c.primaryDark, badge: c.primaryDark, badgeFg: c.onHero },
          idle: { bg: c.surface, border: c.divider, badge: c.surfaceMuted, badgeFg: c.textPrimary },
          muted: { bg: c.surface, border: c.divider, badge: c.surfaceMuted, badgeFg: c.textMuted },
        }[tone];
        const mark = tone === "correct" ? "check" : tone === "wrong" ? "close" : tone === "chosen" ? "check" : null;
        const verdictLabel = tone === "correct" ? (checked ? ", bạn chọn, đúng" : ", đáp án đúng") : tone === "wrong" ? ", bạn chọn, sai" : "";
        return <Pressable key={i} accessibilityRole="checkbox" accessibilityLabel={`${option.key ?? "?"}. ${option.text ?? "Phương án ảnh"}${verdictLabel}`} accessibilityState={{ checked, disabled: disabled || invalidKeys }} disabled={disabled || invalidKeys}
          onPress={() => { if (option.key && owner === questionBankScope()) { haptics.select(); change(owner, key, option.key, question.updated_at); } }}
          style={({ pressed }) => ({ minHeight: 56, paddingVertical: 14, paddingHorizontal: 14, gap: 10, backgroundColor: pressed && tone === "idle" ? c.surfaceMuted : palette.bg,
            borderColor: palette.border, borderWidth: tone === "idle" || tone === "muted" ? 1 : 1.5, borderRadius: 16, opacity: tone === "muted" ? 0.6 : 1 })}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            <View style={{ width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: palette.badge }}>
              {mark ? <Icon name={mark} size={15} color={palette.badgeFg} /> : <Text style={{ color: palette.badgeFg, fontSize: 13, fontWeight: "700" }}>{option.key ?? "?"}</Text>}
            </View>
            <Text style={{ flex: 1, color: tone === "wrong" ? c.danger : tone === "correct" ? c.success : c.textPrimary, fontSize: 15, lineHeight: 22, fontWeight: checked || tone === "correct" ? "600" : "400" }}>{option.text ?? ""}</Text>
            {graded && (tone === "correct" || tone === "wrong") && <Text style={{ color: tone === "correct" ? c.success : c.danger, fontSize: 11, fontWeight: "700" }}>{tone === "correct" ? (checked ? "Bạn chọn · Đúng" : "Đáp án đúng") : "Bạn chọn"}</Text>}
          </View>
          <ZoomImage uri={option.media_url} height={120} label={`Ảnh phương án ${option.key ?? i + 1}`} />
        </Pressable>;
      })}
      {invalidKeys && <Feedback tone="error" message="Phương án thiếu/trùng ký hiệu. Câu này sẽ không được nộp." />}
      {answer?.blocked === "uncertain" && <Feedback tone="error" message="Chưa rõ câu này đã nộp được chưa. Kéo xuống để tải lại." />}
      {answer?.blocked === "stale" && <Feedback tone="info" message="Câu hỏi vừa được cập nhật. Kéo xuống để tải lại rồi chọn lại đáp án." />}
      {!answered && !disabled && <Text style={{ color: c.textMuted, fontSize: 12 }}>Chọn một hoặc nhiều phương án · đổi được đến khi nộp bài</Text>}
      <Explanation result={answered ? result : null} />
      {answered && !result && <Text style={{ color: c.textMuted, fontSize: 13 }}>Đã nhận đáp án. Kết quả chấm sẽ hiện sau khi tải lại.</Text>}
      {history?.question_updated_since_answer === true && history.selected_options && <View style={{ gap: 6, padding: 12, borderRadius: 14, backgroundColor: c.surfaceMuted }}><Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.3 }}>PHƯƠNG ÁN ĐÃ NỘP</Text>{history.selected_options.map((o, i) => <Text key={i} style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20 }}><Text style={{ fontWeight: "700" }}>{o.key}</Text>{o.text ? ` · ${o.text}` : ""}</Text>)}</View>}
      {history?.question_updated_since_answer === true && <Text style={{ color: c.textMuted, fontSize: 12 }}>Câu hỏi đã được sửa sau khi bạn nộp, kết quả tính theo phiên bản lúc nộp.</Text>}
      <View style={{ height: 1, backgroundColor: c.divider }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginLeft: -8 }}>
        {question.question_id != null && <TargetReactions target={{ type: "QUESTION", id: question.question_id }} initial={{ my_reaction: question.my_reaction !== undefined ? question.my_reaction : question.my_interaction?.my_reaction, total_count: question.react_count, reaction_counts: question.reaction_counts }} compact />}
        <CommentsButton type="QUESTION" id={question.question_id} title="Bình luận câu hỏi" iconOnly count={question.comment_count} />
      </View>
      <QuestionExtras owner={owner} sessionId={sessionId} question={question} />
    </AppCard>;
}

/** The card redraws only when its own question, answer or lock changes; the layout callback is ignored on purpose. */
export const MemoPracticeQuestionCard = memo(PracticeQuestionCard, (a, b) =>
  a.owner === b.owner && a.sessionId === b.sessionId && a.question === b.question && a.locked === b.locked && a.number === b.number);
