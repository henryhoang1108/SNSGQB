import { showToast } from "@/components/Toast";
import { useRef, useState } from "react";
import { Alert, Keyboard, ScrollView, Text, View } from "react-native";
import { useMutation } from "@tanstack/react-query";
import { AppButton, AppTextInput, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { SocialSheet } from "@/features/social/SocialSheet";
import { AiRefinementResult } from "./AiRefinementResult";
import { AiWaiting } from "./AiWaiting";
import { refinePromptLimit, type RefineRequest, type RefineResponse } from "./ai-refine.model";
import { applyError, applyRefinement, isRefinementUnavailable, refineError, refineQuestion, type ApplyDecision } from "./ai-refine.service";
import { invalidateReview } from "./queries";
import type { ReviewQuestion } from "./model";

export function AiRefinementSheet({ owner, questionId, question, questionNumber, chatSessionId, disabled, onClose }: {
  owner: string; questionId: number; question: ReviewQuestion; questionNumber: number; chatSessionId?: string;
  disabled: boolean; onClose: () => void;
}) {
  const { colors, typography, spacing } = useAppTheme();
  const [prompt, setPrompt] = useState("");
  const [result, setResult] = useState<RefineResponse>();
  const sending = useRef(false);
  const mutation = useMutation({
    mutationFn: (input: RefineRequest) => refineQuestion(owner, questionId, input),
    retry: false, networkMode: "always", gcTime: 0,
  });
  const apply = useMutation({
    mutationFn: (decision: ApplyDecision) => applyRefinement(owner, questionId, decision),
    retry: false, networkMode: "always", gcTime: 0,
    onSettled: () => invalidateReview(owner),
  });
  const [decided, setDecided] = useState<"APPLIED" | "DISCARDED">();
  const followUp = result?.edit_log_id;
  const warned = result?.hallucination_audit?.is_hallucinated === true ||
    !!result?.hallucination_audit?.violations?.some(v => ["HIGH", "CRITICAL"].includes(v.severity?.trim().toUpperCase() ?? ""));
  const refused = Boolean(result?.suggested_question?.refusal_reason?.trim() && result.suggested_question.refusal_reason.trim().toLowerCase() !== "null");
  function decide(approve: boolean, acknowledged = false) {
    if (followUp == null || apply.isPending || disabled) return;
    if (approve && warned && !acknowledged) {
      Alert.alert("Bản AI có cảnh báo kiểm định", "Hệ thống phát hiện dấu hiệu sai lệch. Bạn xác nhận đã tự rà soát nội dung và vẫn muốn áp dụng?", [
        { text: "Xem lại", style: "cancel" }, { text: "Đã rà soát, áp dụng", onPress: () => decide(true, true) },
      ]);
      return;
    }
    if (!approve) {
      Alert.alert("Bỏ bản AI này?", "Câu hỏi gốc được giữ nguyên.", [
        { text: "Hủy", style: "cancel" }, { text: "Bỏ bản AI", style: "destructive", onPress: () => send(false, false) },
      ]);
      return;
    }
    send(true, acknowledged);
  }
  function send(approve: boolean, acknowledged: boolean) {
    if (followUp == null) return;
    apply.mutate({ editLogId: followUp, approve, acknowledged }, { onSuccess: () => { setDecided(approve ? "APPLIED" : "DISCARDED"); showToast(approve ? "Đã áp dụng bản AI" : "Đã bỏ bản AI", approve ? "success" : "info", "sparkle"); } });
  }
  const unavailable = isRefinementUnavailable(mutation.error);
  const cannotSend = disabled || unavailable || !prompt.trim() || prompt.length > refinePromptLimit;
  function submit() {
    if (sending.current || cannotSend) return;
    sending.current = true;
    Keyboard.dismiss();
    mutation.mutate({
      prompt,
      ...(chatSessionId !== undefined && { chat_session_id: chatSessionId }),
      ...(followUp != null && { previous_edit_log_id: followUp }),
    }, {
      onSuccess: response => { setResult(response); setPrompt(""); setDecided(undefined); apply.reset(); },
      onSettled: () => { sending.current = false; },
    });
  }
  return <SocialSheet title={`Tinh chỉnh câu ${questionNumber} bằng AI`} onClose={onClose}>
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl, gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }}>
        <AppTextInput label="Yêu cầu chỉnh sửa" value={prompt} onChangeText={setPrompt} multiline
          maxLength={refinePromptLimit} style={{ minHeight: 96, maxHeight: 180 }} editable={!disabled && !mutation.isPending && !unavailable}
          placeholder="Ví dụ: Làm rõ đề bài và giải thích đáp án đúng." />
        <Text style={{ ...typography.caption, color: colors.textMuted, textAlign: "right" }}>{prompt.length}/{refinePromptLimit}</Text>
        {mutation.isError && <Feedback tone="error" message={refineError(mutation.error)} />}
        {mutation.isPending ? <AiWaiting /> :
          <AppButton title={mutation.isError ? "Thử gửi lại" : followUp != null ? "Tinh chỉnh tiếp" : "Gửi yêu cầu"} icon="sparkle" disabled={cannotSend} onPress={submit} />}
      </View>
      {result && <AiRefinementResult original={question} result={result} />}
      {result && followUp != null && !refused && (decided ? <View style={{ gap: spacing.sm }}>
        <Feedback tone="success" message={decided === "APPLIED" ? "Đã áp dụng bản AI vào câu hỏi." : "Đã bỏ bản AI. Câu hỏi gốc được giữ nguyên."} />
        <AppButton title="Đóng" variant="secondary" onPress={onClose} />
      </View> : <View style={{ gap: spacing.sm }}>
        {apply.isError && <Feedback tone="error" message={applyError(apply.error)} />}
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <AppButton title="Bỏ bản AI" icon="close" variant="secondary" style={{ flex: 1 }} disabled={disabled || apply.isPending || mutation.isPending} onPress={() => decide(false)} />
          <AppButton title="Áp dụng vào câu hỏi" icon="check" style={{ flex: 1.3 }} loading={apply.isPending} disabled={disabled || apply.isPending || mutation.isPending} onPress={() => decide(true)} />
        </View>
        <Text style={{ ...typography.caption, color: colors.textMuted }}>Chưa ưng ý? Gõ yêu cầu mới ở trên rồi bấm "Tinh chỉnh tiếp".</Text>
      </View>)}
    </ScrollView>
  </SocialSheet>;
}

/** AI + hallucination audit can take a minute or two: show that it is working and roughly how long. */

