import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Chip, SearchField } from "@/components/Chip";
import { ListHero } from "@/components/PressableCard";
import { AppCard } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { CatalogList } from "./components";
import { searchText } from "./model";
import { TeachingClassCard } from "./TeachingClassCard";
import { useActiveLecturers, useTeachingClasses } from "./teaching-classes.queries";

type Tab = "mine" | "all" | "lecturers";

const HERO: Record<Tab, { title: string; description: string }> = {
  mine: { title: "Lớp bạn phụ trách", description: "Chạm vào một lớp để xem và quản lý sinh viên" },
  all: { title: "Lớp trong học kỳ", description: "Mọi lớp học phần đang mở trong kỳ hiện tại" },
  lecturers: { title: "Giảng viên", description: "Danh bạ giảng viên đang giảng dạy" },
};

export default function TeachingClassesScreen() {
  const [tab, setTab] = useState<Tab>("mine");
  const [history, setHistory] = useState(false);
  const [semesterId, setSemesterId] = useState<number>();
  const [search, setSearch] = useState("");
  const showHistory = tab === "mine" && history;
  const historical = useTeachingClasses({ kind: "mine", includeHistory: true }, showHistory);
  const list = useTeachingClasses(tab === "all" ? { kind: "all" } : { kind: "mine", semesterId },
    tab !== "lecturers" && (!showHistory || semesterId != null));
  const query = showHistory && semesterId == null ? historical : list;
  const semesters = new Map<number, string>();
  if (showHistory && canDisplayCachedRead(historical.error)) {
    historical.data?.forEach(item => {
      if (item.semester_id != null) semesters.set(item.semester_id, item.semester_name || String(item.semester_id));
    });
  }
  const loaded = tab !== "lecturers" && canDisplayCachedRead(query.error) ? query.data : undefined;
  const students = loaded?.reduce((sum, item) => sum + (item.total_students ?? 0), 0);
  const semester = loaded?.find(item => item.active_semester && item.semester_name)?.semester_name;
  const header = <View style={{ gap: 14 }}>
    <ListHero title={HERO[tab].title} description={HERO[tab].description}
      stats={loaded ? [{ label: "Lớp học phần", value: String(loaded.length) }, { label: "Sinh viên", value: String(students ?? 0) },
        ...(semester && !showHistory ? [{ label: "Học kỳ", value: semester }] : [])] : undefined}
      action={{ title: "Tạo lớp học phần", icon: "plus", onPress: () => router.push("/question/course-classes/create") }} />
    <SegmentedControl<Tab> label="Danh mục giảng dạy" value={tab} onChange={value => { setTab(value); setSearch(""); }}
      options={[{ value: "mine", label: "Lớp phụ trách" }, { value: "all", label: "Lớp trong kỳ" }, { value: "lecturers", label: "Giảng viên" }]} />
    {tab === "mine" && <>
      <View accessibilityLabel="Phạm vi học kỳ" style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Chip title="Kỳ hiện tại" icon="calendar" selected={!history} onPress={() => { setHistory(false); setSemesterId(undefined); }} />
        <Chip title="Mọi học kỳ" icon="clock" selected={history} onPress={() => { setHistory(true); setSemesterId(undefined); }} />
      </View>
      {showHistory && semesters.size > 0 && <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        <Chip title="Tất cả học kỳ" selected={semesterId == null} onPress={() => setSemesterId(undefined)} />
        {Array.from(semesters, ([id, name]) => <Chip key={id} title={name} selected={semesterId === id} onPress={() => setSemesterId(id)} />)}
      </View>}
    </>}
    <SearchField label={tab === "lecturers" ? "Tìm giảng viên" : "Tìm lớp theo mã hoặc môn học"} value={search} onChangeText={setSearch} />
  </View>;
  if (tab === "lecturers") return <LecturerDirectory header={header} search={search} />;
  const items = canDisplayCachedRead(query.error) ? (query.data ?? []).filter(item =>
    searchText([item.class_code, item.subject_code, item.subject_name].join(" ")).includes(searchText(search))) : [];
  return <CatalogList query={query} items={items} header={header} itemKey={(item, i) => String(item.course_class_id ?? `class-${i}`)}
    emptyTitle={search.trim() ? "Không tìm thấy lớp phù hợp" : "Chưa có lớp trong học kỳ đã chọn"}
    renderItem={item => <TeachingClassCard item={item} onOpen={() => {
      if (item.course_class_id != null) router.push({ pathname: "/question/course-classes/[classId]", params: { classId: String(item.course_class_id) } });
    }} />} />;
}

function LecturerDirectory({ header, search }: { header: React.ReactElement; search: string }) {
  const { colors, typography } = useAppTheme();
  const query = useActiveLecturers();
  const items = canDisplayCachedRead(query.error) ? (query.data ?? []).filter(item =>
    searchText([item.full_name, item.student_lecturer_code, item.email, item.school_faculty].join(" ")).includes(searchText(search))) : [];
  return <CatalogList query={query} items={items} header={header} emptyTitle="Không tìm thấy giảng viên"
    itemKey={(item, index) => String(item.id ?? `lecturer-${index}`)} renderItem={item => <AppCard style={{ padding: 14, gap: 4, borderRadius: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft }}>
          <Text style={{ color: colors.primaryDark, fontSize: 14, fontWeight: "800" }}>{(item.full_name ?? "GV").trim().split(/\s+/).slice(-2).map(w => w.charAt(0)).join("").toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Text numberOfLines={1} style={{ color: colors.textPrimary, fontSize: 15, fontWeight: "700" }}>{item.full_name || "Giảng viên"}</Text>
          <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 12 }}>{[item.student_lecturer_code, item.school_faculty].filter(Boolean).join(" · ")}</Text>
          {!!item.email && <Text selectable numberOfLines={1} style={{ color: colors.textPrimary, fontSize: 12 }}>{item.email}</Text>}
        </View>
      </View>
    </AppCard>} />;
}
