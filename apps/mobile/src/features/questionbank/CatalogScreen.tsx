import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton, AppTextInput } from "@/components/ui";
import { SegmentedControl } from "@/components/SegmentedControl";
import { router } from "expo-router";
import { Brand, Icon, StudyArtwork } from "@/components/design";
import { LeafSprig } from "@/components/ReferenceArtwork";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { CatalogList, CourseClassCard, SelectedSummary, SubjectCard } from "./components";
import { filterCourseClasses, filterSubjects } from "./model";
import { useEnrolledCourseClasses, useSubjects } from "./queries";

export default function CatalogScreen() {
  const { colors: c, typography } = useAppTheme();
  const role = useAuthStore(s => s.user?.role);
  const [tab, setTab] = useState<"subjects" | "classes">("subjects");
  const [searches, setSearches] = useState({ subjects: "", classes: "" });
  const subjects = useSubjects(tab === "subjects");
  const classes = useEnrolledCourseClasses(tab === "classes");
  const search = searches[tab];
  const header = <View style={{ gap: 19 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Brand small /><AppButton compact iconOnly icon="settings" title="Cài đặt giao diện" variant="ghost" onPress={() => router.push("/settings")} /></View>
    <View style={{ minHeight: 86, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Text accessibilityRole="header" style={{ ...typography.heading, flex: 1, color: c.textPrimary }}>Ngân hàng câu hỏi</Text>
      <View style={{ width: 94, alignItems: "center" }}><View style={{ position: "absolute", right: -15, top: -30 }}><LeafSprig /></View><StudyArtwork compact /></View>
    </View>
    <SelectedSummary />
    {role === "LECTURER" && <AppButton icon="people" title="Quản lý lớp học phần" variant="secondary" onPress={() => router.push("/question/course-classes")} />}
    {role === "LECTURER" && <AppButton icon="check" title="Xét duyệt câu hỏi" variant="secondary" onPress={() => router.push("/question/review")} />}
    <View style={{ flexDirection: "row", gap: 10 }}>
      {([{ icon: "edit", title: "Đề xuất", route: "/question/submissions" }, { icon: "book", title: "Luyện tập", route: "/question/practice" }, { icon: "exam", title: "Đề thi", route: "/question/exams" }, { icon: "play", title: "Video", route: "/social/videos" }] as const).map(item => <Pressable key={item.route} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => router.push(item.route)} style={({ pressed }) => ({ flex: 1, minHeight: 78, padding: 8, borderRadius: 12, backgroundColor: pressed ? c.primarySoft : c.surface, alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 0.5, borderColor: c.divider })}><Icon name={item.icon} color={c.primaryDark} size={22} /><Text style={{ fontSize: 12, fontWeight: "500", color: c.textPrimary }}>{item.title}</Text></Pressable>)}
    </View>
    <SegmentedControl label="Danh mục câu hỏi" value={tab} onChange={setTab}
      options={[{ value: "subjects", label: "Môn học", icon: "book" }, { value: "classes", label: "Lớp của tôi", icon: "people" }]} />
    <AppTextInput label={tab === "subjects" ? "Tìm môn học" : "Tìm lớp học phần"} value={search} autoCorrect={false} autoCapitalize="none"
      placeholder={tab === "subjects" ? "Tên hoặc mã môn học…" : "Mã lớp, môn học, học kỳ…"}
      onChangeText={value => setSearches(values => ({ ...values, [tab]: value }))}
      trailing={<View style={{ paddingRight: 14 }}><Icon name="search" size={19} color={c.textMuted} /></View>} />
  </View>;
  if (tab === "subjects") {
    const items = filterSubjects(subjects.data ?? [], search);
    return <CatalogList fullSafeArea transitionKey="subjects" query={subjects} items={items} header={header} renderItem={item => <SubjectCard item={item} />}
      itemKey={(item, index) => `${item.subject_id ?? "subject"}:${index}`} emptyTitle={search.trim() ? "Không tìm thấy môn học" : "Chưa có môn học"}
      emptyDescription={search.trim() ? "Thử tên hoặc mã môn khác. Tìm kiếm áp dụng trên danh sách đã tải." : "Kéo xuống để tải lại danh mục môn học."} />;
  }
  const items = filterCourseClasses(classes.data ?? [], search);
  return <CatalogList fullSafeArea transitionKey="classes" query={classes} items={items} header={header} renderItem={item => <CourseClassCard item={item} />}
    itemKey={(item, index) => `${item.course_class_id ?? "class"}:${index}`} emptyTitle={search.trim() ? "Không tìm thấy lớp phù hợp" : "Chưa có lớp học phần"}
    emptyDescription={search.trim() ? "Thử mã lớp, tên môn hoặc học kỳ khác." : "Chưa có lớp trong danh sách tham gia của bạn. Kéo xuống để kiểm tra lại."} />;
}
