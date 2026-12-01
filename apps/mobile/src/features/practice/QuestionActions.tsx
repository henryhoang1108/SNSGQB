import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton, AppCard, AppTextInput, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { rateRequestSchema, reportRequestSchema, type PracticeQuestion } from "./model";
import { usePracticeAction } from "./queries";
import { practiceError } from "./service";

export default function QuestionActions({ owner, sessionId, question }: { owner: string; sessionId: number; question: PracticeQuestion }) {
  const { colors: c, typography } = useAppTheme();
  const [ratingDraft, setRating] = useState<number>();
  const [commentDraft, setComment] = useState<string>();
  const rating = ratingDraft ?? question.my_interaction?.my_rating;
  const comment = commentDraft ?? question.my_interaction?.rating_comment ?? "";
  const [description, setDescription] = useState("");
  const [rateError, setRateError] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const rate = usePracticeAction(); const report = usePracticeAction();
  const id = question.question_id;
  return <>
    <AppCard><Text style={{ ...typography.subheading, color: c.textPrimary }}>Đánh giá chất lượng</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{[0, 1, 2, 3, 4].map(value => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${value + 1} sao`} accessibilityState={{ selected: rating === value }} disabled={rate.isPending}
        onPress={() => { setRating(value); setRateError(null); rate.reset(); }} style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: rating === value ? c.primarySoft : c.surfaceMuted, borderWidth: 1, borderColor: rating === value ? c.primaryDark : c.divider }}><Text style={{ color: c.textPrimary }}>{value + 1} ★</Text></Pressable>)}</View>
      <AppTextInput label="Nhận xét (tối đa 500 ký tự, tùy chọn)" multiline value={comment} editable={!rate.isPending} onChangeText={text => { setComment(text); setRateError(null); rate.reset(); }} />
      <Feedback tone="error" message={rateError || (rate.error ? practiceError(rate.error) : null)} />
      {rate.data?.kind === "rate" && <Feedback tone="success" message={`Đã lưu đánh giá.${rate.data.data.new_avg_rating != null ? ` Trung bình ${Number((rate.data.data.new_avg_rating + 1).toFixed(2))}/5 sao.` : ""}${rate.data.data.new_rating_count != null ? ` Tổng cộng ${rate.data.data.new_rating_count} lượt.` : ""}`} />}
      <AppButton title={question.my_interaction?.rated ? "Cập nhật đánh giá" : "Gửi đánh giá"} loading={rate.isPending} disabled={id == null || rate.isPending} onPress={() => {
        if (id == null || rate.isPending) return;
        const parsed = rateRequestSchema.safeParse({ rating, comment });
        if (!parsed.success) { setRateError("Chọn từ 1 đến 5 sao và nhập nhận xét tối đa 500 ký tự."); return; }
        rate.mutate({ owner, sessionId, questionId: id!, action: { kind: "rate", ...parsed.data } });
      }} />
    </AppCard>
    <AppCard><Text style={{ ...typography.subheading, color: c.textPrimary }}>Báo lỗi câu hỏi</Text>
      {question.my_interaction?.reported && <Feedback tone="info" message="Bạn đã báo lỗi. Để cập nhật, nhập toàn bộ mô tả mới." />}
      <AppTextInput label="Mô tả lỗi (bắt buộc, tối đa 500 ký tự)" multiline value={description} editable={!report.isPending} onChangeText={text => { setDescription(text); setReportError(null); report.reset(); }} />
      <Feedback tone="error" message={reportError || (report.error ? practiceError(report.error) : null)} />
      {report.data?.kind === "report" && <Feedback tone="success" message="Đã lưu báo lỗi." />}
      <AppButton title={question.my_interaction?.reported ? "Cập nhật báo lỗi" : "Gửi báo lỗi"} loading={report.isPending} disabled={id == null || report.isPending} onPress={() => {
        if (id == null || report.isPending) return;
        const parsed = reportRequestSchema.safeParse({ description });
        if (!parsed.success) { setReportError(parsed.error.issues[0]?.message ?? "Mô tả không hợp lệ"); return; }
        report.mutate({ owner, sessionId, questionId: id!, action: { kind: "report", ...parsed.data } });
      }} />
    </AppCard>
  </>;
}
