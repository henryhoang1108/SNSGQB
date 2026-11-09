import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton, AppTextInput } from "@/components/ui";
import { router } from "expo-router";
import { Brand, Eyebrow, Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { CatalogList, CourseClassCard, DemoNotice, SelectedSummary, SubjectCard } from "./components";
import { filterCourseClasses, filterSubjects } from "./model";
import { useEnrolledCourseClasses, useSubjects } from "./queries";

export default function CatalogScreen() {
  const { colors: c, typography } = useAppTheme();
  const [tab, setTab] = useState<"subjects" | "classes">("subjects");
  const [searches, setSearches] = useState({ subjects: "", classes: "" });
  const subjects = useSubjects(tab === "subjects");
  const classes = useEnrolledCourseClasses(tab === "classes");
  const search = searches[tab];
  const header = <View style={{ gap: 19 }}>
    <Brand small />
    <View style={{ gap: 9 }}><Eyebrow>QUESTION BANK · BẮT ĐẦU TỪ TÒ MÒ</Eyebrow>
      <Text accessibilityRole="header" style={{ ...typography.title, color: c.textPrimary }}>Không gian câu hỏi</Text>
      <Text style={{ ...typography.body, color: c.textMuted }}>Tìm môn học, khám phá lớp của bạn và chọn nơi bắt đầu đóng góp.</Text>
    </View>
    <DemoNotice /><SelectedSummary />
    <AppButton title="Đề xuất của tôi" variant="secondary" onPress={() => router.push("/question/submissions")} />
    <AppButton title="Luyện tập theo ID phiên" variant="secondary" onPress={() => router.push("/question/practice")} />
    <AppButton title="Đề thi của tôi / Tạo đề" variant="secondary" onPress={() => router.push("/question/exams")} />
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 5, backgroundColor: c.surfaceMuted, padding: 5, borderRadius: 16 }}>
      {([{ value: "subjects", label: "Môn học" }, { value: "classes", label: "Lớp của tôi" }] as const).map(item => <Pressable key={item.value}
        accessibilityRole="tab" accessibilityState={{ selected: tab === item.value }} onPress={() => setTab(item.value)}
        style={{ flex: 1, minHeight: 45, justifyContent: "center", alignItems: "center", borderRadius: 12, backgroundColor: tab === item.value ? c.surface : c.surfaceMuted }}>
        <Text style={{ fontSize: 13, fontWeight: "600", color: tab === item.value ? c.primaryDark : c.textMuted }}>{item.label}</Text>
      </Pressable>)}
    </View>
    <AppTextInput label={tab === "subjects" ? "Tìm môn học" : "Tìm lớp học phần"} value={search} autoCorrect={false} autoCapitalize="none"
      placeholder={tab === "subjects" ? "Tên hoặc mã môn học…" : "Mã lớp, môn học, học kỳ…"}
      onChangeText={value => setSearches(values => ({ ...values, [tab]: value }))}
      trailing={<View style={{ paddingRight: 14 }}><Icon name="book" size={19} color={c.textMuted} /></View>} />
  </View>;
  if (tab === "subjects") {
    const items = filterSubjects(subjects.data ?? [], search);
    return <CatalogList fullSafeArea query={subjects} items={items} header={header} renderItem={item => <SubjectCard item={item} />}
      itemKey={(item, index) => `${item.subject_id ?? "subject"}:${index}`} emptyTitle={search.trim() ? "Không tìm thấy môn học" : "Chưa có môn học"}
      emptyDescription={search.trim() ? "Thử tên hoặc mã môn khác. Tìm kiếm áp dụng trên danh sách đã tải." : "Kéo xuống để tải lại danh mục môn học."} />;
  }
  const items = filterCourseClasses(classes.data ?? [], search);
  return <CatalogList fullSafeArea query={classes} items={items} header={header} renderItem={item => <CourseClassCard item={item} />}
    itemKey={(item, index) => `${item.course_class_id ?? "class"}:${index}`} emptyTitle={search.trim() ? "Không tìm thấy lớp phù hợp" : "Chưa có lớp học phần"}
    emptyDescription={search.trim() ? "Thử mã lớp, tên môn hoặc học kỳ khác." : "Chưa có lớp trong danh sách tham gia của bạn. Kéo xuống để kiểm tra lại."} />;
}
