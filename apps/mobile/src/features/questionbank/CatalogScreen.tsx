import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton } from "@/components/ui";
import { Chip, SearchField } from "@/components/Chip";
import { CatalogHero } from "./CatalogHero";
import { router } from "expo-router";
import { Icon, type IconName } from "@/components/design";
import { softSurface } from "@/theme/surfaces";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { CatalogList, CourseClassCard, SelectedSummary, SubjectCard } from "./components";
import { filterCourseClasses, filterSubjects } from "./model";
import { useEnrolledCourseClasses, useSubjects } from "./queries";

type Tool = { icon: IconName; title: string; label: string; hint: string; route: "/question/review" | "/question/course-classes" | "/question/submissions" | "/question/practice" | "/question/exams" | "/social/videos"; tone: "primary" | "accent" | "info" | "warning" };

export default function CatalogScreen() {
  const { colors: c, isDark } = useAppTheme();
  const role = useAuthStore(s => s.user?.role);
  const [tab, setTab] = useState<"subjects" | "classes">("subjects");
  const [searches, setSearches] = useState({ subjects: "", classes: "" });
  const subjects = useSubjects(tab === "subjects");
  const classes = useEnrolledCourseClasses(tab === "classes" && role !== "LECTURER");
  const search = searches[tab];
  const clearSearch = () => setSearches(values => ({ ...values, [tab]: "" }));
  const clearAction = search.trim() ? { title: "Xóa tìm kiếm", onPress: clearSearch } : undefined;
  const lecturer = role === "LECTURER";
  const tools: Tool[] = [
    ...(lecturer ? [
      { icon: "check", title: "Xét duyệt", label: "Xét duyệt câu hỏi", hint: "Câu hỏi chờ duyệt", route: "/question/review", tone: "primary" },
      { icon: "people", title: "Lớp học phần", label: "Quản lý lớp học phần", hint: "Lớp bạn phụ trách", route: "/question/course-classes", tone: "info" },
    ] as Tool[] : []),
    // Proposals need a class the user studies in; lecturers have the Đề thi tab and home shortcut for exams.
    ...(lecturer ? [] : [{ icon: "edit", title: "Đề xuất", label: "Đề xuất", hint: "Gửi câu hỏi mới", route: "/question/submissions", tone: "primary" }] as Tool[]),
    // Practice is for students (answers count toward question stats and points); exams are lecturer-only in the API.
    ...(lecturer ? [] : [{ icon: "target", title: "Luyện tập", label: "Luyện tập", hint: "Làm theo bộ câu hỏi", route: "/question/practice", tone: "accent" }] as Tool[]),
    { icon: "play", title: "Video", label: "Video", hint: "Bài giảng môn học", route: "/social/videos", tone: "warning" },
  ];
  const tones = { primary: [c.primarySoft, c.primaryDark], accent: [c.accentSoft, c.accent], info: [c.surfaceMuted, c.info], warning: [c.accentSoft, c.warning] } as const;
  const featured = tools.find(item => item.route === (lecturer ? "/question/review" : "/question/practice"))!;
  const feature = lecturer
    ? { icon: "check" as IconName, title: "Xét duyệt", detail: "Duyệt câu hỏi sinh viên gửi", action: "Mở" }
    : { icon: "target" as IconName, title: "Luyện tập", detail: "Làm bộ câu hỏi, xem đáp án ngay", action: "Bắt đầu" };
  const rest = tools.filter(item => item !== featured);
  const count = tab === "subjects" ? filterSubjects(subjects.data ?? [], search).length : filterCourseClasses(classes.data ?? [], search).length;
  const loaded = tab === "subjects" ? subjects.data != null : classes.data != null;
  const header = <View style={{ gap: 18 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -0.8 }}>Câu hỏi</Text>
        <Text style={{ color: c.textMuted, fontSize: 13 }}>Học · đóng góp · luyện tập mỗi ngày</Text>
      </View>
      <AppButton compact iconOnly icon="search" title="Tìm câu hỏi" variant="ghost" onPress={() => router.push("/search")} />
      <AppButton compact iconOnly icon="settings" title="Cài đặt" variant="ghost" onPress={() => router.push("/settings")} />
    </View>
    <CatalogHero lecturer={lecturer} />
    <SelectedSummary />
    <View style={{ gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={featured.label} accessibilityHint={featured.hint} onPress={() => router.push(featured.route)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 22, backgroundColor: c.accentSoft, overflow: "hidden",
          opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
        <View accessible={false} pointerEvents="none" style={{ position: "absolute", right: -18, bottom: -26, opacity: 0.12 }}><Icon name={feature.icon} size={120} color={c.accent} /></View>
        <View style={{ width: 52, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: c.surface }}>
          <Icon name={feature.icon} size={26} color={c.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: c.textPrimary, fontSize: 17, fontWeight: "800" }}>{feature.title}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 13 }}>{feature.detail}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: c.accent }}>
          <Text style={{ color: c.onHero, fontSize: 13, fontWeight: "800" }}>{feature.action}</Text><Icon name="chevron" size={12} color={c.onHero} />
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {rest.map(item => <Pressable key={item.route} accessibilityRole="button" accessibilityLabel={item.label} accessibilityHint={item.hint} onPress={() => router.push(item.route)}
          style={({ pressed }) => ({ ...softSurface(c, isDark), flexBasis: "46%", flexGrow: 1, minHeight: 104, padding: 14, gap: 10, borderRadius: 20, backgroundColor: c.surface, overflow: "hidden",
            opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
          <View accessible={false} pointerEvents="none" style={{ position: "absolute", right: -14, bottom: -16, opacity: 0.08 }}><Icon name={item.icon} size={84} color={tones[item.tone][1]} /></View>
          <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: tones[item.tone][0] }}>
            <Icon name={item.icon} size={20} color={tones[item.tone][1]} />
          </View>
          <View style={{ gap: 1 }}>
            <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 15, fontWeight: "800" }}>{item.title}</Text>
            <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12 }}>{item.hint}</Text>
          </View>
        </Pressable>)}
      </View>
    </View>
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: c.textPrimary, fontSize: 19, fontWeight: "800", letterSpacing: -0.3 }}>Danh mục</Text>
        {loaded && <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "600" }}>{count} {tab === "subjects" ? "môn học" : "lớp"}</Text>}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Danh mục câu hỏi" style={{ flexDirection: "row", gap: 8 }}>
        <Chip title="Danh mục: Môn học" label="Môn học" icon="book" selected={tab === "subjects"} onPress={() => setTab("subjects")} />
        {!lecturer && <Chip title="Danh mục: Lớp của tôi" label="Lớp của tôi" icon="people" selected={tab === "classes"} onPress={() => setTab("classes")} />}
      </View>
      <SearchField label={tab === "subjects" ? "Tìm môn học" : "Tìm lớp học phần"} value={search} maxLength={100}
        placeholder={tab === "subjects" ? "Tên hoặc mã môn học…" : "Mã lớp, môn học, học kỳ…"}
        onChangeText={value => setSearches(values => ({ ...values, [tab]: value }))} />
    </View>
  </View>;
  if (tab === "subjects") {
    const items = filterSubjects(subjects.data ?? [], search);
    return <CatalogList fullSafeArea transitionKey="subjects" query={subjects} items={items} header={header} renderItem={item => <SubjectCard item={item} />}
      itemKey={(item, index) => `${item.subject_id ?? "subject"}:${index}`} emptyAction={clearAction} emptyTitle={search.trim() ? "Không tìm thấy môn học" : "Chưa có môn học"}
      emptyDescription={search.trim() ? "Thử tên hoặc mã môn khác. Tìm kiếm áp dụng trên danh sách đã tải." : "Kéo xuống để tải lại danh mục môn học."} />;
  }
  const items = filterCourseClasses(classes.data ?? [], search);
  return <CatalogList fullSafeArea transitionKey="classes" query={classes} items={items} header={header} renderItem={item => <CourseClassCard item={item} />}
    itemKey={(item, index) => `${item.course_class_id ?? "class"}:${index}`} emptyAction={clearAction} emptyTitle={search.trim() ? "Không tìm thấy lớp phù hợp" : "Chưa có lớp học phần"}
    emptyDescription={search.trim() ? "Thử mã lớp, tên môn hoặc học kỳ khác." : "Chưa có lớp trong danh sách tham gia của bạn. Kéo xuống để kiểm tra lại."} />;
}
