import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton, AppCard, Feedback } from "@/components/ui";
import { SocialImage } from "@/features/social/components";
import { useAppTheme } from "@/theme/useAppTheme";
import { compareOptions, originalOptions, type RefineOption, type RefineResponse } from "./ai-refine.model";
import type { ReviewQuestion } from "./model";

const metric = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 6 });
const severityLabel: Record<string, string> = { LOW: "Thấp", MEDIUM: "Trung bình", HIGH: "Cao", CRITICAL: "Nghiêm trọng" };
// Violation types are free-form codes from the audit; known ones get a Vietnamese name, unknown ones a generic one.
const violationLabel: Record<string, string> = {
  CONTRADICTION: "Mâu thuẫn", HALLUCINATION: "Thông tin bịa đặt", FACTUAL_ERROR: "Sai kiến thức", INCONSISTENCY: "Không nhất quán",
  UNSUPPORTED_CLAIM: "Khẳng định thiếu căn cứ", AMBIGUITY: "Mơ hồ", LOGIC_ERROR: "Lỗi lập luận",
};
function violationName(type?: string | null) { const key = type?.trim().toUpperCase(); return key && violationLabel[key] ? violationLabel[key] : "Điểm cần xem lại"; }

function AuditCard({ audit }: { audit: RefineResponse["hallucination_audit"] }) {
  const { colors, typography, spacing } = useAppTheme();
  const serious = audit?.violations?.some(item => ["HIGH", "CRITICAL"].includes(item.severity?.trim().toUpperCase() ?? ""));
  const conclusion = audit?.is_hallucinated === true ? "Có dấu hiệu ảo giác."
    : audit?.is_hallucinated === false ? "Không phát hiện dấu hiệu ảo giác." : "Chưa có kết luận kiểm định.";
  return <AppCard style={{ gap: spacing.sm }}>
    <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>Kiểm tra độ chính xác</Text>
    <Feedback tone={serious || audit?.is_hallucinated ? "warning" : "info"} message={conclusion} />
    {!!serious && <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.danger, fontWeight: "700" }}>
      Có cảnh báo mức cao hoặc nghiêm trọng. Giảng viên cần tự rà soát nội dung trước khi sử dụng.
    </Text>}
    {audit?.confidence_score != null && <Text style={{ ...typography.body, color: colors.textPrimary }}>
      Điểm tin cậy · {metric.format(audit.confidence_score)} / 1. Điểm này không bảo đảm nội dung chính xác.
    </Text>}
    {audit?.belief_tree_depth != null && <Text style={{ ...typography.body, color: colors.textPrimary }}>Độ sâu kiểm định · {audit.belief_tree_depth}</Text>}
    {audit?.violations?.length === 0 && <Text style={{ ...typography.caption, color: colors.textMuted }}>Không có vi phạm được liệt kê.</Text>}
    {audit?.violations?.map((item, index) => {
      const severity = item.severity?.trim().toUpperCase();
      const localized = severity ? severityLabel[severity] : undefined;
      const severityText = localized ? `mức ${localized.toLowerCase()}` : undefined;
      return <View key={index} style={{ gap: spacing.xs, borderTopWidth: 1, borderColor: colors.divider, paddingTop: spacing.sm }}>
        <Text style={{ ...typography.body, color: colors.textPrimary, fontWeight: "600" }}>{violationName(item.type)}{severityText ? ` · ${severityText}` : ""}</Text>
        {!!item.detail && <Text selectable style={{ ...typography.body, color: colors.textPrimary }}>{item.detail}</Text>}
        {!!item.node_statement && <Text selectable style={{ ...typography.caption, color: colors.textMuted }}>Nhận định liên quan · {item.node_statement.replace(/^Node\s*\d+\s*:\s*/i, "")}</Text>}
      </View>;
    })}
  </AppCard>;
}

function OptionVersion({ label, option, fields }: {
  label: string; option?: RefineOption; fields: { text: boolean; answer: boolean; image: boolean };
}) {
  const { colors, typography, spacing } = useAppTheme();
  return <View style={{ gap: spacing.xs }}>
    <Text style={{ ...typography.caption, color: colors.textMuted, fontWeight: "600" }}>{label}</Text>
    {!option ? <Text style={{ ...typography.body, color: colors.textMuted }}>Không có phương án ở bản này.</Text> : <>
      {fields.text && <Text selectable style={{ ...typography.body, color: colors.textPrimary }}>{option.text || "Không có văn bản"}</Text>}
      {fields.answer && <Text style={{ ...typography.caption, color: colors.textPrimary }}>{option.is_correct == null ? "Chưa có thông tin đáp án" : option.is_correct ? "Đáp án đúng" : "Đáp án nhiễu"}</Text>}
      {fields.image && (option.media_url ? <View style={{ width: "100%", maxWidth: 240 }}><SocialImage key={option.media_url} uri={option.media_url} /></View>
        : <Text style={{ ...typography.caption, color: colors.textMuted }}>{option.media_id != null ? "Có ảnh đính kèm" : "Không có ảnh ở bản này"}</Text>)}
    </>}
  </View>;
}

function Comparison({ original, result }: { original: ReviewQuestion; result: RefineResponse }) {
  const { colors, typography, spacing } = useAppTheme();
  const [showOriginal, setShowOriginal] = useState(false);
  const suggested = result.suggested_question;
  const refusal = suggested?.refusal_reason?.trim();
  const refused = Boolean(refusal && refusal.toLowerCase() !== "null");
  const oldOptions = originalOptions(original);
  const options = suggested?.options ? compareOptions(oldOptions, suggested.options) : [];
  const oldOrder = oldOptions.map(item => item.key);
  const newOrder = suggested?.options?.map(item => item.key);
  const reordered = newOrder && newOrder.length === oldOrder.length && newOrder.every(key => key && oldOrder.includes(key)) &&
    new Set(newOrder).size === newOrder.length && newOrder.some((key, index) => key !== oldOrder[index]);
  const changes = [
    { label: "Đề bài", before: original.content, after: suggested?.content },
    { label: "Giải thích", before: original.explanation, after: suggested?.explanation },
  ].filter(change => change.after != null && change.after !== change.before);
  const noSuggestion = suggested?.content == null && suggested?.explanation == null && suggested?.options == null;
  return <AppCard style={{ gap: spacing.md }}>
    <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>So sánh đề xuất</Text>
    {refused && <Feedback tone="warning" message={`AI từ chối yêu cầu. ${refusal}`} />}
    {noSuggestion && !refused && <Text style={{ ...typography.body, color: colors.textMuted }}>AI chưa trả về nội dung đề xuất.</Text>}
    {!noSuggestion && !changes.length && !options.length && !reordered && <Text style={{ ...typography.body, color: colors.textMuted }}>Các phần AI trả về giống với câu hỏi gốc.</Text>}
    {changes.map(({ label, before, after }) => <View key={label} style={{ gap: spacing.xs }}>
      <Text style={{ ...typography.body, color: colors.textPrimary, fontWeight: "700" }}>{label} đề xuất</Text>
      {showOriginal && <Text selectable style={{ ...typography.body, color: colors.textMuted }}>Bản gốc · {before || "Chưa có nội dung"}</Text>}
      <Text selectable style={{ ...typography.body, color: colors.textPrimary }}>{after || "Bản đề xuất để trống"}</Text>
    </View>)}
    {reordered && <Text style={{ ...typography.body, color: colors.textPrimary }}>Thứ tự phương án · {oldOrder.join(", ")} → {newOrder.join(", ")}</Text>}
    {options.map((row, index) => <View key={`${row.key}:${index}`} style={{ gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderColor: colors.divider }}>
      <Text style={{ ...typography.body, color: colors.textPrimary, fontWeight: "700" }}>Phương án {row.key}{!row.before ? " · Mới" : !row.after ? " · Bỏ khỏi đề xuất" : ""}</Text>
      {row.before && <OptionVersion label="Bản gốc" option={row.before} fields={row} />}
      {row.after && <OptionVersion label="AI đề xuất" option={row.after} fields={row} />}
    </View>)}
    <AppButton title={showOriginal ? "Ẩn câu hỏi gốc" : "Xem câu hỏi gốc"} variant="secondary" onPress={() => setShowOriginal(value => !value)} />
    {showOriginal && <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>Câu hỏi gốc</Text>
      {original.content && !changes.some(change => change.label === "Đề bài") && <Text selectable style={{ ...typography.body, color: colors.textPrimary }}>{original.content}</Text>}
      {original.image_urls?.map((uri, index) => <View key={`${uri}:${index}`} style={{ width: "100%", maxWidth: 240 }}><SocialImage uri={uri} /></View>)}
      {oldOptions.map((option, index) => <OptionVersion key={index} label={`Phương án ${option.key ?? index + 1}`} option={option} fields={{ text: true, answer: true, image: Boolean(option.media_url || option.media_id) }} />)}
      {original.explanation && !changes.some(change => change.label === "Giải thích") && <Text selectable style={{ ...typography.body, color: colors.textPrimary }}>Giải thích · {original.explanation}</Text>}
    </View>}
  </AppCard>;
}

export function AiRefinementResult({ original, result }: { original: ReviewQuestion; result: RefineResponse }) {
  const { colors, typography, spacing } = useAppTheme();
  return <View style={{ gap: spacing.md }}>
    <AuditCard audit={result.hallucination_audit} />
    <Comparison original={original} result={result} />
  </View>;
}
