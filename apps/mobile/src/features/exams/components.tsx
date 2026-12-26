import { Text, View } from "react-native";
import { Icon } from "@/components/design";
import { ExpandableText } from "@/components/ExpandableText";
import { ZoomImage } from "@/components/ZoomImage";
import { AppCard } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { difficultyLabels } from "@/features/questionbank/proposal.model";
import { formatDateTime } from "@/utils/date-time";
import type { ExamDetail } from "./model";
const levels = { easy: "Dễ", medium: "Trung bình", hard: "Khó", unclassified: "Chưa phân loại" } as const;
type Level = keyof typeof levels;
const order = Object.keys(levels) as Level[];
// Traffic-light hues far apart in tone, so easy / medium / hard never blend into each other.
const LEVEL_COLORS = {
  light: { easy: "#2E9E5B", medium: "#E8A317", hard: "#D63B3B", unclassified: "#C3CAC6" },
  dark: { easy: "#5CCB8A", medium: "#F5C04A", hard: "#F27777", unclassified: "#56605B" },
} as const;
export function levelColor(isDark: boolean, level: Level) { return LEVEL_COLORS[isDark ? "dark" : "light"][level]; }

/** Stacked difficulty bar with a small legend (counts of easy / medium / hard / unclassified questions). */
export function ExamStatistic({ statistic }: { statistic: ExamDetail["statistic"] }) {
  const { colors: c, isDark } = useAppTheme();
  if (!statistic) return null;
  const parts = order.flatMap(level => { const count = statistic[`${level}_count`]; return count == null ? [] : [{ level, count }]; });
  if (!parts.length) return null;
  const total = parts.reduce((sum, p) => sum + p.count, 0);
  return <View style={{ gap: 8 }}>
    {total > 0 && <View style={{ flexDirection: "row", gap: 2, height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: c.surfaceMuted }}>
      {parts.filter(p => p.count > 0).map(p => <View key={p.level} style={{ flex: p.count, backgroundColor: levelColor(isDark, p.level) }} />)}
    </View>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 4 }}>
      {parts.map(p => <View key={p.level} style={{ flexDirection: "row", alignItems: "center", gap: 6, opacity: p.count ? 1 : 0.5 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: levelColor(isDark, p.level) }} />
        <Text style={{ color: c.textSecondary, fontSize: 12.5, fontWeight: p.count ? "600" : "400" }}>{`${levels[p.level]}: ${p.count}`}</Text>
      </View>)}
    </View>
  </View>;
}

function Meta({ icon, text }: { icon: "exam" | "clock" | "book"; text: string }) {
  const { colors: c } = useAppTheme();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: c.surfaceMuted }}>
    <Icon name={icon} size={13} color={c.textSecondary} /><Text style={{ color: c.textSecondary, fontSize: 12.5, fontWeight: "600" }}>{text}</Text>
  </View>;
}

function SectionTitle({ icon, title, right }: { icon: "exam" | "filter" | "chevron"; title: string; right?: string }) {
  const { colors: c } = useAppTheme();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
    <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}><Icon name={icon} size={16} color={c.primaryDark} /></View>
    <Text style={{ flex: 1, color: c.textPrimary, fontSize: 16, fontWeight: "800" }}>{title}</Text>
    {right && <Text style={{ color: c.textMuted, fontSize: 12.5 }}>{right}</Text>}
  </View>;
}

export function ExamMatrices({ exam }: { exam: ExamDetail }) {
  const { colors: c, isDark } = useAppTheme();
  const matrix = exam.difficulty_matrix;
  const rows = exam.topic_matrix?.rows ?? [];
  if (!matrix?.requested && !rows.length) return null;
  return <AppCard><SectionTitle icon="filter" title="Ma trận đề thi" />
    {matrix?.requested && order.map(level => {
      const weight = matrix.requested?.[level];
      const actual = matrix.actual?.[`${level}_count`];
      return weight == null ? null : <View key={level} style={{ gap: 6 }}>
        <Text style={{ color: c.textPrimary, fontSize: 14 }}>{levels[level]} · {Number((weight * 100).toFixed(2))}%{actual == null ? "" : ` · ${actual} câu`}</Text>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceMuted, overflow: "hidden" }}><View style={{ width: `${Math.min(100, weight * 100)}%`, height: 6, backgroundColor: levelColor(isDark, level) }} /></View>
      </View>;
    })}
    {rows.map((row, i) => <View key={row.topic_id ?? `untagged-${i}`} style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: c.surfaceMuted }}>
      <Text style={{ color: c.textPrimary, fontWeight: "600", lineHeight: 20 }}>{row.topic_name || "Chưa gắn chủ đề"}{row.requested_weight != null ? ` · ${Number((row.requested_weight * 100).toFixed(2))}%` : ""}{row.requested_count != null ? ` · Yêu cầu ${row.requested_count} câu` : ""}{row.actual_count != null ? ` · Đã chọn ${row.actual_count} câu` : ""}</Text>
      <ExamStatistic statistic={row.actual_by_difficulty} />
    </View>)}
  </AppCard>;
}

/** Header block of an exam: icon tile, title, subject and quick facts, then the difficulty bar. Internal ids stay hidden. */
export function ExamInfo({ exam }: { exam: Omit<ExamDetail, "questions"> }) {
  const { colors: c } = useAppTheme();
  const created = formatDateTime(exam.created_at);
  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <View style={{ width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: c.primaryDark }}><Icon name="exam" size={22} color={c.onHero} /></View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={3} style={{ color: c.textPrimary, fontSize: 18, lineHeight: 24, fontWeight: "800" }}>{exam.title ?? "Đề chưa có tiêu đề"}</Text>
        {exam.subject_name != null && !(exam.title ?? "").includes(exam.subject_name) && <Text numberOfLines={1} style={{ color: c.textSecondary, fontSize: 13.5 }}>{exam.subject_name}</Text>}
      </View>
    </View>
    {(exam.question_count != null || created) && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {exam.question_count != null && <Meta icon="exam" text={`${exam.question_count} câu`} />}
      {created && <Meta icon="clock" text={created} />}
    </View>}
    <ExamStatistic statistic={exam.statistic ?? exam.difficulty_matrix?.actual} />
  </View>;
}

export function ExamQuestions({ exam }: { exam: ExamDetail }) {
  const { colors: c } = useAppTheme();
  const questions = exam.questions ?? [];
  if (!questions.length) return null;
  return <>
    <View style={{ paddingHorizontal: 4, paddingTop: 4 }}><SectionTitle icon="exam" title="Câu hỏi trong đề" right={`${questions.length} câu`} /></View>
    {questions.map((q, index) => <AppCard key={`${q.question_id ?? "missing"}:${index}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ minWidth: 30, height: 30, paddingHorizontal: 6, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}>
          <Text style={{ color: c.primaryDark, fontWeight: "800" }}>{q.order ?? index + 1}</Text>
        </View>
        <Text style={{ flex: 1, color: c.textPrimary, fontSize: 15, fontWeight: "700" }}>Câu {q.order ?? index + 1}</Text>
        {q.difficulty != null && <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: "600", paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: c.surfaceMuted, overflow: "hidden" }}>Độ khó: {difficultyLabels[q.difficulty]}</Text>}
      </View>
      {q.topic != null && <Text style={{ color: c.textMuted, fontSize: 12.5 }}>Chủ đề: {q.topic}</Text>}
      <ExpandableText text={q.content ?? "Chưa có nội dung"} lines={6} style={{ color: c.textPrimary, fontSize: 16, lineHeight: 24, fontWeight: "500" }} />
      {q.image_urls?.map((uri, i) => <ZoomImage key={i} uri={uri} label={`Ảnh câu ${index + 1}`} />)}
      <View style={{ gap: 8 }}>
        {q.options?.map((o, i) => { const right = o.is_correct === true; return <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 12, borderRadius: 14,
          borderWidth: 1.5, borderColor: right ? c.success : c.divider, backgroundColor: right ? c.inputComplete : c.surface }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: right ? c.success : c.surfaceMuted }}>
            <Text style={{ color: right ? c.onHero : c.textSecondary, fontWeight: "800", fontSize: 12.5 }}>{right ? "✓" : o.key ?? "?"}</Text>
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ color: c.textPrimary, lineHeight: 22 }}>{o.key ?? "?"}. {o.text ?? ""}{right ? " · Đáp án đúng" : ""}</Text>
            {o.media_url ? <ZoomImage uri={o.media_url} height={120} label={`Ảnh phương án ${o.key ?? i + 1}`} /> : null}
          </View>
        </View>; })}
      </View>
    </AppCard>)}
  </>;
}
