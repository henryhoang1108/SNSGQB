import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { useMyProfile } from "@/features/profile/hooks";
import { questionBankScope, useCourseClassSelection } from "./selection.store";

const number = new Intl.NumberFormat("vi-VN");

/** Dark hero at the top of the question bank: your contribution so far and the one next step that matters. */
export function CatalogHero({ lecturer }: { lecturer: boolean }) {
  const { colors: c } = useAppTheme();
  const profile = useMyProfile();
  const p = canDisplayCachedRead(profile.error) ? profile.data : undefined;
  const scope = questionBankScope();
  const selected = useCourseClassSelection(s => s.owner === scope ? s.selected : null);
  const proposed = p?.total_proposed_questions;
  const points = p?.gamification_points;

  const action = lecturer
    ? { title: "Xét duyệt câu hỏi", hint: "Duyệt câu hỏi sinh viên vừa gửi", icon: "check" as const, go: () => router.push("/question/review") }
    : selected?.course_class_id != null
      ? { title: "Đề xuất câu hỏi", hint: `Cho lớp ${selected.class_code ?? "#" + selected.course_class_id}`, icon: "edit" as const,
        go: () => router.push({ pathname: "/question/selected", params: { courseClassId: String(selected.course_class_id) } }) }
      : { title: "Chọn lớp để đề xuất", hint: "Câu hỏi được gửi theo lớp học phần", icon: "people" as const, go: () => router.push("/question/classes") };

  return <View style={{ borderRadius: 24, padding: 18, gap: 16, backgroundColor: c.hero, overflow: "hidden" }}>
    {/* Stacked "question cards" artwork. */}
    <View accessible={false} pointerEvents="none" style={{ position: "absolute", right: -18, top: 14 }}>
      <View style={{ position: "absolute", right: 36, top: 10, width: 92, height: 112, borderRadius: 16, backgroundColor: c.heroShape, opacity: 0.55, transform: [{ rotate: "-14deg" }] }} />
      <View style={{ position: "absolute", right: 14, top: 4, width: 92, height: 112, borderRadius: 16, backgroundColor: c.heroShape, opacity: 0.8, transform: [{ rotate: "-4deg" }] }} />
      <View style={{ width: 92, height: 112, borderRadius: 16, padding: 12, gap: 7, backgroundColor: "rgba(255,255,255,0.12)", transform: [{ rotate: "8deg" }] }}>
        <View style={{ height: 6, width: "80%", borderRadius: 3, backgroundColor: "rgba(255,255,255,0.45)" }} />
        <View style={{ height: 6, width: "55%", borderRadius: 3, backgroundColor: "rgba(255,255,255,0.3)" }} />
        {["A", "B", "C"].map((letter, i) => <View key={letter} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <View style={{ width: 13, height: 13, borderRadius: 7, backgroundColor: i === 1 ? c.accent : "rgba(255,255,255,0.25)" }} />
          <View style={{ height: 5, flex: 1, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.22)" }} />
        </View>)}
      </View>
    </View>

    <View style={{ gap: 4, paddingRight: 96 }}>
      <Text style={{ color: c.heroMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.8 }}>{lecturer ? "KHÔNG GIAN GIẢNG VIÊN" : "ĐÓNG GÓP CỦA BẠN"}</Text>
      {lecturer
        ? <Text style={{ color: c.onHero, fontSize: 22, lineHeight: 28, fontWeight: "800", letterSpacing: -0.4 }}>Cùng sinh viên xây ngân hàng câu hỏi</Text>
        : <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
          <Text style={{ color: c.onHero, fontSize: 40, lineHeight: 46, fontWeight: "800", letterSpacing: -1, fontVariant: ["tabular-nums"] }}>{proposed != null ? number.format(proposed) : "–"}</Text>
          <Text style={{ color: c.heroMuted, fontSize: 14, fontWeight: "600" }}>câu đã đề xuất</Text>
        </View>}
      {points != null && <View style={{ flexDirection: "row", alignSelf: "flex-start", alignItems: "center", gap: 5, marginTop: 4, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.12)" }}>
        <Icon name="sparkle" size={12} color={c.accent} />
        <Text style={{ color: c.onHero, fontSize: 12, fontWeight: "700" }}>{number.format(points)} điểm tích lũy</Text>
      </View>}
    </View>

    <Pressable accessibilityRole="button" accessibilityLabel={action.title} accessibilityHint={action.hint} onPress={action.go}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 6, paddingRight: 14, borderRadius: 18, backgroundColor: c.onHero, opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: c.hero }}>
        <Icon name={action.icon} size={19} color={c.onHero} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.hero, fontSize: 15, fontWeight: "800" }}>{action.title}</Text>
        <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12 }}>{action.hint}</Text>
      </View>
      <Icon name="chevron" size={16} color={c.hero} />
    </Pressable>
  </View>;
}
