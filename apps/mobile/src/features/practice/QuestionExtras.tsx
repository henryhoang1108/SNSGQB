import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import type { PracticeQuestion } from "./model";
import QuestionActions from "./QuestionActions";
import QuestionInsights from "./QuestionInsights";

/**
 * Rating, error report and statistics folded behind one quiet row, so a long scroll of questions
 * stays light: nothing is fetched until the learner opens it.
 */
export default function QuestionExtras({ owner, sessionId, question }: { owner: string; sessionId: number; question: PracticeQuestion }) {
  const { colors: c } = useAppTheme();
  const [open, setOpen] = useState(false);
  return <View style={{ gap: 12 }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={open ? "Ẩn đánh giá và thống kê" : "Đánh giá, báo lỗi và thống kê câu hỏi"} onPress={() => setOpen(v => !v)}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}>
      <Icon name="medal" size={15} color={c.textMuted} />
      <Text style={{ flex: 1, color: c.textMuted, fontSize: 13, fontWeight: "600" }}>Đánh giá · báo lỗi · thống kê</Text>
      <View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={14} color={c.textMuted} /></View>
    </Pressable>
    {open && <View style={{ gap: 12 }}>
      <QuestionActions owner={owner} sessionId={sessionId} question={question} />
      <QuestionInsights questionId={question.question_id ?? null} />
    </View>}
  </View>;
}
