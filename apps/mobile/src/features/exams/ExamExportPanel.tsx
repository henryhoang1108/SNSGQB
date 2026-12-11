import { useState } from "react";
import { Switch, Text, View } from "react-native";
import { AppButton, AppCard, Feedback } from "@/components/ui";
import { Icon } from "@/components/design";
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
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft }}><Icon name="download" size={16} color={colors.accent} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: "800" }}>{subject ? "Xuất tài liệu ôn tập của môn" : "Xuất đề thi"}</Text>
        <Text style={{ color: colors.textMuted, fontSize: 12.5 }}>{subject ? "Gồm câu hỏi ở mọi học kỳ và trạng thái xét duyệt." : "Tải về rồi lưu vào máy hoặc gửi qua ứng dụng khác."}</Text>
      </View>
    </View>
    <View style={{ flexDirection: "row", gap: 10 }}>
      {(["pdf", "xlsx"] as const).map(value => <AppButton key={value} title={value === "pdf" ? "PDF" : "Excel (XLSX)"}
        selected={format === value} variant={format === value ? "primary" : "secondary"} compact disabled={working} onPress={() => setFormat(value)} />)}
    </View>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: colors.surfaceMuted }}>
      <Switch accessibilityLabel={label} value={answers} disabled={working} onValueChange={setAnswers} />
      <Text style={{ flex: 1, color: colors.textPrimary, fontWeight: "600" }}>{label}</Text>
    </View>
    {working && <Feedback tone="info" message={progress == null ? "Đang chuẩn bị tệp…" : `Đã tải ${Math.round(progress * 100)}%`} />}
    <AppButton icon="download" title="Tải và lưu/chia sẻ" loading={working} disabled={working} onPress={() => void share()} />
    {feedback && <Feedback tone={feedback.error ? "error" : "success"} message={feedback.text} />}
  </AppCard>;
}
