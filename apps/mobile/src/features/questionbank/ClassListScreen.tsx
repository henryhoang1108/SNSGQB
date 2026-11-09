import { useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { AppButton, AppTextInput, EmptyState, ScreenContainer } from "@/components/ui";
import { Eyebrow } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { CatalogList, CourseClassCard, DemoNotice, SelectedSummary } from "./components";
import { filterCourseClasses, routeId } from "./model";
import { useEnrolledCourseClasses } from "./queries";

export default function ClassListScreen() {
  const { colors: c, typography } = useAppTheme();
  const params = useLocalSearchParams<{ subjectId?: string | string[] }>();
  const subjectId = routeId(params.subjectId);
  const invalid = params.subjectId != null && subjectId == null;
  const query = useEnrolledCourseClasses(!invalid);
  const [search, setSearch] = useState("");
  const items = invalid ? [] : filterCourseClasses(query.data ?? [], search, subjectId ?? undefined);
  const subjectName = subjectId == null ? undefined : query.data?.find(item => item.subject_id === subjectId)?.subject_name;
  if (invalid) return <><Stack.Screen options={{ title: "Lớp học phần" }} /><ScreenContainer>
    <EmptyState title="Mã môn học không hợp lệ" description="Quay lại danh mục để chọn môn học." />
    <AppButton title="Về danh mục" onPress={() => router.replace("/(tabs)/questions")} />
  </ScreenContainer></>;
  return <><Stack.Screen options={{ title: "Lớp học phần của tôi" }} />
    <CatalogList query={query} items={items} header={<View style={{ gap: 17 }}>
      <Eyebrow>LỚP HỌC PHẦN ĐANG THAM GIA</Eyebrow>
      <Text accessibilityRole="header" style={{ ...typography.heading, color: c.textPrimary }}>{subjectName ?? (subjectId != null ? "Lớp học phần của môn" : "Lớp học phần của tôi")}</Text>
      <Text style={{ ...typography.body, color: c.textMuted }}>Chọn một lớp để xem thông tin. Danh sách gồm cả học kỳ hiện tại và lịch sử.</Text>
      <DemoNotice /><SelectedSummary />
      <AppTextInput label="Tìm lớp" placeholder="Mã lớp, môn học hoặc học kỳ…" value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} />
    </View>}
      renderItem={item => <CourseClassCard item={item} />} itemKey={(item, index) => `${item.course_class_id ?? "class"}:${index}`}
      emptyTitle={invalid ? "Mã môn học không hợp lệ" : search.trim() ? "Không tìm thấy lớp phù hợp" : "Chưa có lớp trong danh sách"}
      emptyDescription={invalid ? "Quay lại danh mục để chọn môn học." : "Thử đổi từ khóa hoặc kéo xuống để tải lại. Chỉ các lớp bạn tham gia mới xuất hiện ở đây."} />
  </>;
}
