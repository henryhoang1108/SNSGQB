import { Text, View } from "react-native";
import { AppCard, Feedback, LoadingState } from "@/components/ui";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useCatalogScope } from "@/features/questionbank/queries";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import { GameResultsList } from "./GameResultsList";
import { uniqueRows, usePredictionHistory, type Prediction } from "./results";

const gameLabels = new Map([
  ["GAME_1_PARTICIPANTS", "Game 1 · Số sinh viên nộp câu hỏi"],
  ["GAME_2_APPROVED_QUESTIONS", "Game 2 · Số câu hỏi được duyệt"],
  ["GAME_3_AUTHOR_CONFIDENCE", "Game 3 · Độ tự tin của tác giả"],
  ["GAME_4_SUBJECT_BANK_SIZE", "Game 4 · Quy mô ngân hàng câu hỏi"],
  ["GAME_5_REPORT_ERROR", "Game 5 · Báo lỗi câu hỏi"],
  ["GAME_6_LLM_IDENTIFICATION", "Game 6 · Nhận diện câu hỏi do AI tạo"],
]);
const targetLabels = new Map([
  ["COURSE_CLASS", "Lớp học phần"], ["SESSION", "Phiên đề xuất"],
  ["SUBJECT", "Môn học"], ["GAME6_SESSION", "Phiên Game 6"],
]);
const dataLabels = new Map([
  ["predicted_count", "Số lượng dự đoán"], ["actual_count", "Số lượng thực tế"],
  ["predicted_llm_count", "Số câu do AI tạo dự đoán"], ["predicted_human_count", "Số câu do người tạo dự đoán"],
  ["predicted_bank_size", "Quy mô dự đoán"], ["selected_llm_question_ids", "Số câu nghi do AI tạo"],
  ["matchedQuestions", "Số câu khớp"], ["nonMatchingQuestions", "Số câu không khớp"], ["questionEvaluations", "Đánh giá từng câu"],
]);

export default function PredictionHistoryScreen() {
  const owner = useCatalogScope();
  return owner ? <PredictionHistory key={owner} owner={owner} /> : <LoadingState />;
}

function PredictionHistory({ owner }: { owner: string }) {
  const query = usePredictionHistory(owner);
  const rows = canDisplayCachedRead(query.error) ? query.data?.pages.flatMap(page => page.contents) ?? [] : [];
  return <GameResultsList query={query} items={uniqueRows(rows, item => item.prediction_id)}
    keyExtractor={(item, index) => String(item.prediction_id ?? `row-${index}`)}
    emptyTitle="Bạn chưa có lịch sử dự đoán"
    renderItem={({ item }) => <PredictionCard item={item} />} />;
}

function outcome(item: Prediction) {
  if (item.status === "PENDING") return { tone: "info", message: "Đang chờ kết quả" } as const;
  if (item.status !== "RESOLVED") return { tone: "info", message: "Chưa rõ trạng thái" } as const;
  if (item.actual_data?.outcome === "INSUFFICIENT_RATINGS") return { tone: "info", message: "Đã chốt · Chưa đủ lượt đánh giá" } as const;
  if (item.is_correct === true) return { tone: "success", message: "Dự đoán đúng" } as const;
  if (item.is_correct === false) return { tone: "error", message: "Dự đoán sai" } as const;
  return { tone: "info", message: "Đã chốt · Chưa có kết quả đúng hoặc sai" } as const;
}

function PredictionCard({ item }: { item: Prediction }) {
  const { colors, typography } = useAppTheme();
  const target = targetLabels.get(item.target_type ?? "") ?? item.target_type ?? "Chưa rõ đối tượng";
  const dates = [
    ["Ngày gửi", item.created_at], ["Ngày mục tiêu", item.target_date], ["Ngày chốt", item.resolved_at],
  ] as const;
  return <AppCard>
    <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>
      {gameLabels.get(item.game_type ?? "") ?? item.game_type ?? "Dự đoán"}
    </Text>
    <Text style={{ color: colors.textMuted }}>{target}{item.target_id != null ? ` · #${item.target_id}` : ""}</Text>
    <Feedback {...outcome(item)} />
    <View style={{ gap: 5 }}>
      {dates.map(([label, value]) => <Text key={label} style={{ color: colors.textMuted }}>{label} · {formatDateTime(value) ?? "—"}</Text>)}
    </View>
    <PredictionData label="Dữ liệu dự đoán" data={item.prediction_data} />
    <PredictionData label="Kết quả thực tế" data={item.actual_data} />
  </AppCard>;
}

function PredictionData({ label, data }: { label: string; data: Prediction["prediction_data"] }) {
  const { colors } = useAppTheme();
  // Only fields with a human label are shown; nested objects become a short count, never raw JSON.
  const fields = Object.entries(data ?? {}).filter(([key]) => dataLabels.has(key));
  return <View style={{ gap: 6 }}>
    <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>{label}</Text>
    {fields.length === 0 && <Text style={{ color: colors.textMuted }}>Chưa có dữ liệu</Text>}
    {fields.map(([key, value]) => <Text key={key} selectable style={{ color: colors.textMuted }}>
      {dataLabels.get(key)} · {value == null ? "—" : typeof value === "boolean" ? value ? "Có" : "Không"
        : Array.isArray(value) ? `${value.length} mục` : typeof value === "object" ? `${Object.keys(value).length} mục` : String(value)}
    </Text>)}
  </View>;
}
