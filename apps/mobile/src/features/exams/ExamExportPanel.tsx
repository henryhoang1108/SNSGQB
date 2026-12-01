import { useState } from "react";
import { Switch, Text, View } from "react-native";
import { AppButton, AppCard, Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { exportAndShareExam, exportAndShareSubject } from "./export";
import { examError } from "./service";

export function ExamExportPanel({ owner, id, subject = false }: { owner: string; id: number; subject?: boolean }) {
  const { colors } = useAppTheme();
  const [format, setFormat] = useState<"pdf" | "xlsx">("pdf");
  const [answers, setAnswers] = useState(subject);
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();
  async function share() {
    if (working) return;
    setWorking(true); setFeedback(undefined); setProgress(null);
    try {
      const result = subject ? await exportAndShareSubject(owner, id, { format, include_answer: answers }, setProgress)
        : await exportAndShareExam(owner, id, { format, include_answer_key: answers }, setProgress);
      setFeedback({ text: `Đã tải ${result.fileName} và mở bảng chia sẻ.`, error: false });
    } catch (error) { setFeedback({ text: examError(error, "export"), error: true }); }
    finally { setWorking(false); }
  }
  const label = subject ? "Kèm đáp án và lời giải" : "Kèm bảng đáp án";
  return <AppCard>
    <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>{subject ? "Xuất tài liệu ôn tập của môn" : "Xuất đề thi"}</Text>
    {subject && <Text style={{ color: colors.textMuted }}>Gồm câu hỏi ở mọi học kỳ và trạng thái xét duyệt.</Text>}
    <View style={{ flexDirection: "row", gap: 10 }}>
      {(["pdf", "xlsx"] as const).map(value => <AppButton key={value} title={value === "pdf" ? "PDF" : "Excel (XLSX)"}
        selected={format === value} variant={format === value ? "primary" : "secondary"} compact disabled={working} onPress={() => setFormat(value)} />)}
    </View>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Switch accessibilityLabel={label} value={answers} disabled={working} onValueChange={setAnswers} />
      <Text style={{ color: colors.textPrimary }}>{label}</Text>
    </View>
    {working && <Feedback tone="info" message={progress == null ? "Đang chuẩn bị tệp…" : `Đã tải ${Math.round(progress * 100)}%`} />}
    <AppButton icon="download" title="Tải và lưu/chia sẻ" loading={working} disabled={working} onPress={() => void share()} />
    {feedback && <Feedback tone={feedback.error ? "error" : "success"} message={feedback.text} />}
  </AppCard>;
}
