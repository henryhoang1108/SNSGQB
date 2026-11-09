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
      message={result.is_correct === true ? "Backend xác nhận: Chính xác" : result.is_correct === false ? "Backend xác nhận: Chưa chính xác" : "Backend đã ghi nhận; phản hồi không có kết quả đúng/sai."} />
    {result.correct_answer != null && <Text selectable style={{ color: c.textPrimary }}>Đáp án backend: {result.correct_answer}</Text>}
    {result.explanation != null && <Text selectable style={{ color: c.textPrimary, lineHeight: 24 }}>Giải thích: {result.explanation}</Text>}
  </AppCard>;
}
export function Metrics({ title, values }: { title: string; values?: Record<string, number> | null }) {
  const { colors: c } = useAppTheme();
  if (values == null) return null;
  return <View style={{ gap: 8 }}><Text style={{ color: c.textPrimary, fontWeight: "600" }}>{title}</Text>
    {Object.entries(values).map(([key, value]) => <Text key={key} style={{ color: c.textMuted }}>{key}: {value}</Text>)}
  </View>;
}
