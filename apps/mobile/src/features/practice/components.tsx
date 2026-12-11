import { Image, Text, View } from "react-native";
import { AppCard, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import type { AnswerResult } from "./model";
export function PracticeImage({ uri }: { uri?: string | null }) {
  const { colors: c } = useAppTheme();
  return uri && /^https:\/\//i.test(uri) ? <Image source={{ uri }} accessibilityLabel="Ảnh minh họa câu hỏi/phương án" resizeMode="contain" style={{ height: 190, width: "100%", backgroundColor: c.surfaceMuted, borderRadius: 12 }} /> : null;
}
export function AnswerFeedback({ result }: { result: AnswerResult | null }) {
  const { colors: c } = useAppTheme();
  if (!result) return null;
  return <AppCard>
    <Feedback tone={result.is_correct === false ? "error" : result.is_correct === true ? "success" : "info"}
      message={result.is_correct === true ? "Chính xác" : result.is_correct === false ? "Chưa chính xác" : "Đã ghi nhận câu trả lời. Phản hồi không có kết quả chấm."} />
    {result.correct_answer != null && <Text selectable style={{ color: c.textPrimary }}>Đáp án đúng: {result.correct_answer}</Text>}
    {result.explanation != null && <Text selectable style={{ color: c.textPrimary, lineHeight: 24 }}>Giải thích: {result.explanation}</Text>}
  </AppCard>;
}
/** The "why" after grading, in a calm tinted box: right/wrong is already shown by the option colours. */
export function Explanation({ result }: { result: AnswerResult | null }) {
  const { colors: c } = useAppTheme();
  if (!result || (result.explanation == null && result.correct_answer == null)) return null;
  const tone = result.is_correct === false ? c.danger : result.is_correct === true ? c.success : c.primaryDark;
  return <View style={{ gap: 6, padding: 14, borderRadius: 16, backgroundColor: c.surfaceMuted }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Text style={{ fontSize: 14 }}>💡</Text>
      <Text style={{ flex: 1, color: c.textPrimary, fontSize: 13, fontWeight: "700" }}>Giải thích</Text>
      {result.correct_answer != null && <Text style={{ color: tone, fontSize: 12, fontWeight: "700" }}>Đáp án: {result.correct_answer}</Text>}
    </View>
    {result.explanation != null && <Text selectable style={{ color: c.textPrimary, fontSize: 14, lineHeight: 22 }}>{result.explanation}</Text>}
  </View>;
}
export function Metrics({ title, values }: { title: string; values?: Record<string, number> | null }) {
  const { colors: c } = useAppTheme();
  if (values == null) return null;
  return <View style={{ gap: 8 }}><Text style={{ color: c.textPrimary, fontWeight: "600" }}>{title}</Text>
    {Object.entries(values).map(([key, value]) => <Text key={key} style={{ color: c.textMuted }}>{key}: {value}</Text>)}
  </View>;
}
