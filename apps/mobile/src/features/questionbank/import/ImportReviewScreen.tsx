import { showToast } from "@/components/Toast";
import { userFacingErrorText } from "@/utils/errors";
import { useRef, useState, type ComponentRef } from "react";
import { Alert, Pressable, ScrollView, Text, View, Platform } from "react-native";
import { router, usePreventRemove } from "expo-router";
import { AppButton, AppCard, Feedback, ScreenContainer } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope, useCourseClassSelection } from "../selection.store";
import { useProposalDraft } from "../proposal.store";
import { ProposalQuestionCard } from "../ProposalEditor";
import { importWarnings } from "./parse";
import { pickQuestionFile } from "./picker";
import { useQuestionImport, type ImportDecision, type ImportItem } from "./import.store";
import { mergeImported } from "./merge";

export default function ImportReviewScreen() {
  const { colors: c } = useAppTheme();
  const scope = questionBankScope();
  const store = useQuestionImport();
  const selection = useCourseClassSelection();
  const subjectId = selection.owner === scope ? selection.selected?.subject_id : null;
  const items = store.owner === scope ? store.items : [];
  const [index, setIndex] = useState(0);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  usePreventRemove(items.length > 0 && !leaving, ({ repeat }) => {
    Alert.alert("Bỏ kết quả nhập?", "Các câu chưa thêm vào bản nháp sẽ bị bỏ.", [
      { text: "Ở lại", style: "cancel" },
      { text: "Bỏ", style: "destructive", onPress: () => { setLeaving(true); store.clear(); repeat(); } },
    ]);
  });

  const pick = async () => {
    if (!scope || reading) return;
    setError(null); setReading(true);
    try {
      const picked = await pickQuestionFile();
      if (picked && scope === questionBankScope()) { store.load(scope, picked); setIndex(0); }
    } catch (e) {
      setError(e instanceof Error ? userFacingErrorText(e.message, "Không đọc được file. Hãy thử file PDF hoặc DOCX khác.") : "Không đọc được file.");
    } finally { setReading(false); }
  };

  if (!items.length) return <ScreenContainer>
    <ImportIntro />
    <Feedback tone="error" message={error} />
    <AppButton icon="plus" title={reading ? "Đang đọc file…" : "Chọn file PDF hoặc DOCX"} loading={reading} disabled={reading || !scope} onPress={pick} />
  </ScreenContainer>;

  const current = Math.min(index, items.length - 1);
  const item = items[current]!;
  const warnings = importWarnings(item.question);
  const counts = { kept: items.filter(i => i.decision === "kept").length, skipped: items.filter(i => i.decision === "skipped").length };
  const pending = items.length - counts.kept - counts.skipped;
  const go = (next: number) => { setIndex(Math.max(0, Math.min(items.length - 1, next))); scrollRef.current?.scrollTo({ y: 0, animated: true }); };
  const nextPending = (from: number) => {
    for (let step = 1; step <= items.length; step++) {
      const at = (from + step) % items.length;
      if (items[at]?.decision === "pending") return at;
    }
    return -1;
  };
  const decide = (decision: ImportDecision) => {
    if (decision === "kept" && warnings.length) {
      Alert.alert("Câu này còn thiếu", `${warnings.join(", ")}. Vẫn giữ để sửa tiếp trong bản nháp?`, [
        { text: "Sửa ngay", style: "cancel" },
        { text: "Vẫn giữ", onPress: () => apply(decision) },
      ]);
      return;
    }
    apply(decision);
  };
  const apply = (decision: ImportDecision) => {
    store.decide(current, decision);
    const next = nextPending(current);
    if (next >= 0 && next !== current) go(next);
  };
  const keepAllReady = () => items.forEach((it, i) => {
    if (it.decision === "pending" && importWarnings(it.question).length === 0) store.decide(i, "kept");
  });
  const finish = () => {
    if (!scope || !counts.kept) return;
    const kept = items.filter(i => i.decision === "kept").map(i => i.question);
    useProposalDraft.getState().update(scope, d => mergeImported(d, kept, store.title));
    setLeaving(true); store.clear(); showToast(`Đã thêm ${kept.length} câu vào bản nháp`); router.back();
  };
  const readyPending = items.filter(i => i.decision === "pending" && importWarnings(i.question).length === 0).length;

  const bar = <View style={{ position: "absolute", left: 12, right: 12, bottom: 12, padding: 10, gap: 8, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}>
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <AppButton compact iconOnly icon="chevronLeft" title="Câu trước" variant="ghost" disabled={current === 0} onPress={() => go(current - 1)} />
      <View style={{ flex: 1 }}><AppButton compact icon="close" title="Bỏ qua" variant={item.decision === "skipped" ? "danger" : "secondary"} onPress={() => decide("skipped")} /></View>
      <View style={{ flex: 1.3 }}><AppButton compact icon="check" title={item.decision === "kept" ? "Đã giữ" : "Giữ câu này"} variant="primary" selected={item.decision === "kept"} onPress={() => decide("kept")} /></View>
      <AppButton compact iconOnly icon="chevron" title="Câu sau" variant="ghost" disabled={current === items.length - 1} onPress={() => go(current + 1)} />
    </View>
    <AppButton icon="plus" title={counts.kept ? `Thêm ${counts.kept} câu vào bản nháp` : "Chọn câu để thêm vào bản nháp"} disabled={!counts.kept} onPress={finish} />
  </View>;

  return <ScreenContainer backToTop={{ bottom: 96 }} overlay={bar} scrollRef={scrollRef}>
    <AppCard style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: store.kind === "pdf" ? c.accentSoft : c.primarySoft, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontWeight: "800", fontSize: 12, color: store.kind === "pdf" ? c.accent : c.primaryDark }}>{store.kind === "pdf" ? "PDF" : "DOCX"}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontWeight: "700", color: c.textPrimary }}>{store.fileName || "File đã chọn"}</Text>
          <Text style={{ fontSize: 12, color: c.textMuted }}>Tìm thấy {items.length} câu · {counts.kept} giữ · {counts.skipped} bỏ · {pending} chưa xem</Text>
        </View>
        <AppButton compact title="Đổi file" variant="ghost" onPress={() => Alert.alert("Chọn file khác?", "Kết quả của file hiện tại sẽ bị bỏ.", [{ text: "Hủy", style: "cancel" }, { text: "Chọn file khác", onPress: () => { store.clear(); void pick(); } }])} />
      </View>
      <ImportProgress items={items} />
      {readyPending > 0 && <AppButton compact icon="check" variant="secondary" title={`Giữ ${readyPending} câu đầy đủ còn lại`} onPress={keepAllReady} />}
    </AppCard>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
      {items.map((it, i) => <QuestionDot key={i} number={i + 1} item={it} active={i === current} onPress={() => go(i)} />)}
    </ScrollView>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={{ fontSize: 13, fontWeight: "700", color: c.textMuted, letterSpacing: 0.4 }}>CÂU {current + 1}/{items.length}</Text>
      <DecisionPill decision={item.decision} />
    </View>
    {warnings.length > 0 ? <Feedback tone="warning" message={`Cần kiểm tra: ${warnings.join(" · ")}. Sửa trực tiếp bên dưới.`} />
      : <Feedback tone="success" message="Câu hỏi đầy đủ. Kiểm tra đáp án rồi bấm Giữ câu này." />}
    <ProposalQuestionCard key={current} defaultOpen question={item.question} subjectId={subjectId} index={current} disabled={false} errors={{}}
      removeLabel={`Bỏ qua câu ${current + 1}`} update={fn => store.edit(current, fn)} remove={() => decide("skipped")} />
    <View style={{ height: 120 }} />
  </ScreenContainer>;
}

function ImportIntro() {
  const { colors: c } = useAppTheme();
  const sample = ["Câu 1. Thủ đô của Việt Nam là gì?", "A. Huế", "*B. Hà Nội", "C. Đà Nẵng", "D. TP. Hồ Chí Minh", "Giải thích: Hà Nội là thủ đô từ 1976.", "Độ khó: Dễ"];
  return <>
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 26, fontWeight: "800", color: c.textPrimary }}>Nhập câu hỏi từ file</Text>
      <Text style={{ color: c.textSecondary, lineHeight: 20 }}>App đọc file PDF hoặc DOCX, tách từng câu để bạn xem lại, sửa và chọn câu muốn đưa vào bản nháp. File không được gửi lên máy chủ.</Text>
    </View>
    <AppCard style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="book" size={16} color={c.primaryDark} /><Text style={{ fontWeight: "700", color: c.textPrimary }}>Cách trình bày file</Text></View>
      <View style={{ padding: 12, borderRadius: 12, backgroundColor: c.surfaceMuted, gap: 2 }}>
        {sample.map(line => <Text key={line} style={{ fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }), fontSize: 12.5, color: line.startsWith("*") ? c.success : c.textPrimary }}>{line}</Text>)}
      </View>
      {[
        "Mỗi câu bắt đầu bằng \"Câu 1.\", \"Câu 2:\"… hoặc dùng danh sách đánh số của Word.",
        "Phương án bắt đầu bằng A. B. C. D. (hoặc A) B) …).",
        "Đáp án đúng: thêm dấu * trước phương án, in đậm/tô màu phương án đó, hoặc ghi dòng \"Đáp án: B\".",
        "Có thể thêm \"Giải thích:\" và \"Độ khó: Dễ / Trung bình / Khó\".",
        "PDF phải chứa chữ (xuất từ Word); PDF ảnh scan sẽ không đọc được.",
      ].map(tip => <View key={tip} style={{ flexDirection: "row", gap: 8 }}><Text style={{ color: c.primaryDark }}>•</Text><Text style={{ flex: 1, color: c.textSecondary, fontSize: 13, lineHeight: 19 }}>{tip}</Text></View>)}
    </AppCard>
  </>;
}

function ImportProgress({ items }: { items: ImportItem[] }) {
  const { colors: c } = useAppTheme();
  return <View accessibilityRole="progressbar" style={{ flexDirection: "row", height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: c.surfaceMuted }}>
    {items.map((it, i) => <View key={i} style={{ flex: 1, backgroundColor: it.decision === "kept" ? c.success : it.decision === "skipped" ? c.border : "transparent" }} />)}
  </View>;
}

function QuestionDot({ number, item, active, onPress }: { number: number; item: ImportItem; active: boolean; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  const warn = item.decision === "pending" && importWarnings(item.question).length > 0;
  const bg = item.decision === "kept" ? c.success : item.decision === "skipped" ? c.surfaceMuted : warn ? c.accentSoft : c.surface;
  const fg = item.decision === "kept" ? "#fff" : item.decision === "skipped" ? c.textMuted : warn ? c.accent : c.textPrimary;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Câu ${number}`} accessibilityState={{ selected: active }} onPress={onPress}
    style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: bg, borderWidth: active ? 2 : 1, borderColor: active ? c.primaryDark : c.divider }}>
    <Text style={{ fontWeight: "700", color: fg, textDecorationLine: item.decision === "skipped" ? "line-through" : "none" }}>{number}</Text>
  </Pressable>;
}

function DecisionPill({ decision }: { decision: ImportDecision }) {
  const { colors: c } = useAppTheme();
  const meta = decision === "kept" ? { text: "Đã giữ", bg: c.success, fg: "#fff" } : decision === "skipped" ? { text: "Đã bỏ qua", bg: c.surfaceMuted, fg: c.textMuted } : { text: "Chưa quyết định", bg: c.primarySoft, fg: c.primaryDark };
  return <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: meta.bg }}><Text style={{ fontSize: 12, fontWeight: "700", color: meta.fg }}>{meta.text}</Text></View>;
}
