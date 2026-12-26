import { Text, View } from "react-native";
import { PressableCard } from "@/components/PressableCard";
import { Icon, type IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDate } from "@/utils/date-time";
import type { TeachingClass } from "./teaching-classes.model";

export function TeachingClassCard({ item, onOpen }: { item: TeachingClass; onOpen?: () => void }) {
  const { colors: c } = useAppTheme();
  const title = item.class_code || (item.course_class_id != null ? "Lớp học phần" : "Lớp học phần");
  const subject = item.subject_name || item.subject_code;
  if (!onOpen) return <ClassHero item={item} title={title} />;
  return <PressableCard accessibilityLabel={`Xem lớp ${title}${subject ? `, ${subject}` : ""}`} disabled={item.course_class_id == null} onPress={onOpen}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}>
        <Icon name="people" size={21} color={c.primaryDark} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, color: c.textPrimary, fontSize: 17, fontWeight: "800", letterSpacing: -0.2 }}>{title}</Text>
          {item.active_semester && <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 20, borderRadius: 10, backgroundColor: c.primarySoft }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.success }} />
            <Text style={{ color: c.primaryDark, fontSize: 10.5, fontWeight: "700" }}>Đang mở</Text></View>}
        </View>
        {!!subject && <Text numberOfLines={2} style={{ color: c.textSecondary, fontSize: 13.5, lineHeight: 18 }}>{subject}</Text>}
      </View>
    </View>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      {item.total_students != null && <Meta icon="people" text={`${item.total_students} sinh viên`} />}
      {!!item.semester_name && <Meta icon="calendar" text={item.semester_name} />}
      {!!item.lecturer_name && <Meta icon="school" text={item.lecturer_name} />}
    </View>
  </PressableCard>;
}

/** Header of the class detail screen: what class this is and its key numbers at a glance. */
function ClassHero({ item, title }: { item: TeachingClass; title: string }) {
  const { colors: c } = useAppTheme();
  const created = formatDate(item.created_at);
  return <View style={{ borderRadius: 22, padding: 18, gap: 14, backgroundColor: c.hero, overflow: "hidden" }}>
    <View pointerEvents="none" style={{ position: "absolute", right: -50, top: -60, width: 170, height: 170, borderRadius: 85, backgroundColor: c.heroShape, opacity: 0.55 }} />
    <View style={{ gap: 4 }}>
      {!!item.subject_code && <Text style={{ color: c.heroMuted, fontSize: 12, fontWeight: "700", letterSpacing: 1 }}>{item.subject_code}</Text>}
      <Text accessibilityRole="header" style={{ color: c.onHero, fontSize: 24, lineHeight: 30, fontWeight: "700", letterSpacing: -0.4 }}>{title}</Text>
      {!!item.subject_name && <Text style={{ color: c.onHero, fontSize: 15, opacity: 0.9 }}>{item.subject_name}</Text>}
    </View>
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Stat label="Sinh viên" value={item.total_students != null ? String(item.total_students) : "–"} />
      <Stat label={item.active_semester ? "Học kỳ · đang mở" : "Học kỳ"} value={item.semester_name || "–"} />
    </View>
    {(!!item.lecturer_name || !!created) && <Text style={{ color: c.heroMuted, fontSize: 12 }}>{[item.lecturer_name && `Giảng viên ${item.lecturer_name}`, created && `tạo ngày ${created}`].filter(Boolean).join(" · ")}</Text>}
  </View>;
}

function Stat({ label, value }: { label: string; value: string }) {
  const { colors: c } = useAppTheme();
  return <View style={{ flex: 1, padding: 12, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.1)", gap: 2 }}>
    <Text numberOfLines={1} style={{ color: c.onHero, fontSize: 18, fontWeight: "700" }}>{value}</Text>
    <Text numberOfLines={1} style={{ color: c.heroMuted, fontSize: 11 }}>{label}</Text>
  </View>;
}

function Meta({ icon, text }: { icon: IconName; text: string }) {
  const { colors: c } = useAppTheme();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 24, borderRadius: 8, backgroundColor: c.surfaceMuted }}>
    <Icon name={icon} size={11} color={c.textMuted} /><Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 11, fontWeight: "500" }}>{text}</Text>
  </View>;
}
