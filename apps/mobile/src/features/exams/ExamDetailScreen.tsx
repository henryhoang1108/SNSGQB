import { useState } from "react";
import { Switch, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { DemoNotice } from "@/features/questionbank/components";
import { useExam, useExamOwner } from "./queries";
import { examError } from "./service";
import { ExamInfo, ExamQuestions } from "./components";
import { exportAndShareExam } from "./export";
import { useAuthStore } from "@/store/auth.store";
export default function ExamDetailScreen() {
  const params = useLocalSearchParams<{ examId?: string | string[] }>(); const id = routeId(params.examId);
  const owner = useExamOwner(); const query = useExam(id); const { colors: c } = useAppTheme();
  const [format, setFormat] = useState<"pdf" | "xlsx">("pdf"); const [answerKey, setAnswerKey] = useState(false);
  const [working, setWorking] = useState(false); const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<{ owner: string; text: string; error: boolean } | null>(null);
  const role = useAuthStore(s => s.user?.role);
  if (!DEMO_MODE && role !== "LECTURER") return <ScreenContainer><Feedback tone="info" message="Xem và xuất đề thi dành cho giảng viên. Backend vẫn kiểm tra quyền sở hữu đề." /></ScreenContainer>;
  return <ScreenContainer><DemoNotice />
    {id == null ? <EmptyState title="ID đề không hợp lệ" /> : query.isPending ? <LoadingState /> : query.error ? <ErrorState message={examError(query.error)} onRetry={() => void query.refetch()} /> : query.data ? <>
      <AppCard><ExamInfo exam={query.data} /></AppCard><ExamQuestions exam={query.data} />
      {!query.data.questions?.length && <EmptyState title="Backend chưa trả danh sách câu hỏi" />}
      <AppCard><Text style={{ color: c.textPrimary, fontWeight: "600" }}>Xuất đề · Khổ A4</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}><AppButton compact selected={format === "pdf"} icon="exam" title="PDF" variant={format === "pdf" ? "primary" : "secondary"} disabled={working} onPress={() => setFormat("pdf")} />
          <AppButton compact selected={format === "xlsx"} icon="exam" title="Excel (XLSX)" variant={format === "xlsx" ? "primary" : "secondary"} disabled={working} onPress={() => setFormat("xlsx")} /></View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><Switch accessibilityLabel="Xuất kèm bảng đáp án" value={answerKey} disabled={working} onValueChange={setAnswerKey} /><Text style={{ color: c.textPrimary, flex: 1 }}>Kèm bảng đáp án</Text></View>
        {DEMO_MODE && <Feedback tone="info" message="Demo không xuất hoặc tải file giả. Cần Live Mode và quyền backend." />}
        {working && <Feedback tone="info" message={progress == null ? "Đang yêu cầu export/tải file hoặc mở bảng chia sẻ…" : `Đang tải file: ${Math.round(progress * 100)}%`} />}
        <AppButton icon="download" title="Tải và lưu/chia sẻ" loading={working} disabled={DEMO_MODE || working || !owner} onPress={() => {
          if (!owner || !id || DEMO_MODE || working) return;
          setWorking(true); setProgress(null); setMessage(null);
          void exportAndShareExam(owner, id, { format, include_answer_key: answerKey, paper_size: "A4" }, setProgress)
            .then(result => setMessage({ owner, text: `Đã tải ${result.fileName} và mở bảng chia sẻ. Việc lưu/chia sẻ phụ thuộc lựa chọn của bạn.`, error: false }))
            .catch(error => setMessage({ owner, text: examError(error), error: true })).finally(() => setWorking(false));
        }} />
        {message?.owner === owner && <Feedback tone={message.error ? "error" : "success"} message={message.text} />}
      </AppCard>
    </> : <EmptyState title="Không có thông tin đề" />}
  </ScreenContainer>;
}
