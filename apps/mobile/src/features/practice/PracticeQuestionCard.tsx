import { TargetReactions } from "@/features/social/TargetReactions";
import { CommentsButton } from "@/features/social/CommentsButton";
import { useEffect } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { AppButton, AppCard, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { type PracticeQuestion, visibleResult } from "./model";
import { usePracticeAction } from "./queries";
import { answerFailureBlock, practiceError } from "./service";
import { usePracticeState } from "./practice.store";
import { AnswerFeedback, PracticeImage } from "./components";
import QuestionActions from "./QuestionActions";
import QuestionInsights from "./QuestionInsights";

export default function PracticeQuestionCard({ owner, sessionId, question }: { owner: string; sessionId: number; question: PracticeQuestion }) {
  const { colors: c, typography } = useAppTheme();
  const state = usePracticeState(); const mutation = usePracticeAction();
  const key = `${sessionId}:${question.question_id}`;
  const answer = state.owner === owner ? state.answers[key] : undefined;
  const versionMatches = answer?.version === question.updated_at;
  const history = question.my_interaction?.answered === true ? question.hidden_fields : undefined;
  const selected = versionMatches ? answer?.selected ?? [] : [];
  useEffect(() => {
    if (question.my_interaction?.answered === true && answer?.blocked !== "answered") {
      state.set(owner, key, { blocked: "answered" }); mutation.reset(); return;
    }
  }, [owner, key, answer?.blocked, question.my_interaction?.answered]);
  const result = visibleResult(question, versionMatches ? answer?.result : undefined);
  const answered = question.my_interaction?.answered === true || answer?.blocked === "answered";
  const disabled = mutation.isPending || answered || !!answer?.blocked || question.my_interaction?.answered !== false || question.question_id == null;
  const optionKeys = question.options?.map(o => o.key).filter((v): v is string => !!v) ?? [];
  const invalidKeys = !question.options?.length || optionKeys.length !== question.options.length || new Set(optionKeys).size !== optionKeys.length;
  const failedState = mutation.error && answerFailureBlock(mutation.error);
  const showError = mutation.error && (!failedState || failedState === answer?.blocked && failedState !== "answered");
  return <>
    <AppCard><Text style={{ ...typography.subheading, color: c.textPrimary }}>{question.question_code || "Câu hỏi"}</Text>
      <Feedback tone="info" message={answered ? "Đã trả lời — không thể nộp lại" : question.my_interaction?.answered === false ? "Chưa trả lời · Có thể chọn nhiều phương án" : "Chưa xác định trạng thái trả lời. Hãy tải lại trước khi nộp."} />
      <Text selectable style={{ ...typography.body, color: c.textPrimary, lineHeight: 26 }}>{question.content ?? "Chưa có nội dung câu hỏi"}</Text>
      {question.image_urls?.map((uri, i) => <PracticeImage key={i} uri={uri} />)}
      {question.options?.map((option, i) => {
        const checked = history?.selected_options
          ? !history.question_updated_since_answer && history.selected_options.some(o => o.key === option.key)
          : !!option.key && selected.includes(option.key);
        return <Pressable key={i} accessibilityRole="checkbox" accessibilityLabel={`${option.key ?? "?"}. ${option.text ?? "Phương án ảnh"}`} accessibilityState={{ checked, disabled: disabled || invalidKeys }} disabled={disabled || invalidKeys}
          onPress={() => { if (option.key && owner === questionBankScope()) state.change(owner, key, option.key, question.updated_at); }}
          style={{ minHeight: 56, padding: 16, gap: 10, backgroundColor: checked ? c.primarySoft : c.surface, borderColor: checked ? c.primaryDark : c.divider, borderWidth: checked ? 1.5 : 1, borderRadius: 22 }}>
          <Text style={{ color: c.textPrimary, lineHeight: 24 }}>{checked ? "☑" : "☐"} {option.key ?? "?"}. {option.text ?? ""}</Text><PracticeImage uri={option.media_url} />
        </Pressable>;
      })}
      {invalidKeys && <Feedback tone="error" message="Phương án thiếu/trùng ký hiệu. Chưa thể gửi đáp án an toàn." />}
      <Feedback tone="error" message={showError ? practiceError(mutation.error) : answer?.blocked === "uncertain" ? "Tải lại câu hỏi để kiểm tra lần nộp vừa rồi." : null} />
      <AppButton title="Nộp đáp án" loading={mutation.isPending} disabled={disabled || invalidKeys || !selected.length || question.question_id == null} onPress={() => {
        if (disabled || invalidKeys || !selected.length || !question.question_id || owner !== questionBankScope()) return;
        const questionId = question.question_id;
        Alert.alert("Nộp đáp án?", `Bạn đã chọn: ${selected.join(", ")}. Sau khi nộp, bạn không thể đổi đáp án.`, [
          { text: "Xem lại", style: "cancel" },
          { text: "Nộp đáp án", onPress: () => {
            if (owner === questionBankScope()) mutation.mutate({ owner, sessionId, questionId, action: { kind: "answer", question, selected } });
          } },
        ]);
      }} />
    </AppCard>
    <AnswerFeedback result={result} />
    {answered && !result && <Feedback tone="info" message="Đã nhận đáp án. Kết quả chấm chưa có, hãy tải lại câu hỏi sau." />}
    {history?.selected_options && <View style={{ gap: 6 }}><Text style={{ color: c.textMuted }}>Phương án đã nộp</Text>{history.selected_options.map((o, i) => <Text key={i} style={{ color: c.textPrimary }}>{o.key}{o.text ? ` · ${o.text}` : ""}</Text>)}</View>}
    {history?.question_updated_since_answer === true && <Feedback tone="info" message="Câu hỏi đã thay đổi. Kết quả được chấm theo phiên bản lúc bạn nộp bài." />}
    <QuestionActions owner={owner} sessionId={sessionId} question={question} />
      <CommentsButton type="QUESTION" id={question.question_id} title="Bình luận câu hỏi" />
      {question.question_id != null && <TargetReactions target={{ type: "QUESTION", id: question.question_id }} initial={{ my_reaction: question.my_reaction !== undefined ? question.my_reaction : question.my_interaction?.my_reaction, total_count: question.react_count, reaction_counts: question.reaction_counts }} />}
    <QuestionInsights questionId={question.question_id ?? null} />
  </>;
}
