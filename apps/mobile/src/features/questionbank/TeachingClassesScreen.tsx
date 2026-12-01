import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { SegmentedControl } from "@/components/SegmentedControl";
import { AppButton, AppCard, AppTextInput } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { CatalogList } from "./components";
import { searchText } from "./model";
import { TeachingClassCard } from "./TeachingClassCard";
import { useActiveLecturers, useTeachingClasses } from "./teaching-classes.queries";

type Tab = "mine" | "all" | "lecturers";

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
  const header = <View style={{ gap: 12 }}>
    <AppButton title="Tạo lớp học phần" icon="plus" onPress={() => router.push("/question/course-classes/create")} />
    <SegmentedControl<Tab> label="Danh mục giảng dạy" value={tab} onChange={value => { setTab(value); setSearch(""); }}
      options={[{ value: "mine", label: "Lớp phụ trách" }, { value: "all", label: "Lớp trong kỳ" }, { value: "lecturers", label: "Giảng viên" }]} />
    {tab === "mine" && <>
      <SegmentedControl label="Phạm vi học kỳ" value={history ? "history" : "current"}
        onChange={value => { setHistory(value === "history"); setSemesterId(undefined); }}
        options={[{ value: "current", label: "Kỳ hiện tại" }, { value: "history", label: "Mọi học kỳ" }]} />
      {showHistory && semesters.size > 0 && <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        <AppButton compact title="Tất cả" variant="secondary" selected={semesterId == null} onPress={() => setSemesterId(undefined)} />
        {Array.from(semesters, ([id, name]) => <AppButton key={id} compact title={name} variant="secondary"
          selected={semesterId === id} onPress={() => setSemesterId(id)} />)}
      </View>}
    </>}
    <AppTextInput label={tab === "lecturers" ? "Tìm giảng viên" : "Tìm lớp theo mã hoặc môn học"} value={search} onChangeText={setSearch} />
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
    itemKey={(item, index) => String(item.id ?? `lecturer-${index}`)} renderItem={item => <AppCard>
      <Text style={{ ...typography.subheading, color: colors.textPrimary }}>{item.full_name || "Giảng viên"}</Text>
      {!!item.student_lecturer_code && <Text style={{ color: colors.textMuted }}>{item.student_lecturer_code}</Text>}
      {!!item.school_faculty && <Text style={{ color: colors.textMuted }}>{item.school_faculty}</Text>}
      {!!item.email && <Text selectable style={{ color: colors.textMuted }}>{item.email}</Text>}
    </AppCard>} />;
}
