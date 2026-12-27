import { useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { AppButton, AppTextInput, EmptyState, ScreenContainer } from "@/components/ui";
import { Eyebrow } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { CatalogList, CourseClassCard, SelectedSummary } from "./components";
import { filterCourseClasses, routeId } from "./model";
import { useEnrolledCourseClasses, useSubjects } from "./queries";

export default function ClassListScreen() {
  const { colors: c, typography } = useAppTheme();
  const params = useLocalSearchParams<{ subjectId?: string | string[] }>();
  const subjectId = routeId(params.subjectId);
  const invalid = params.subjectId != null && subjectId == null;
  const query = useEnrolledCourseClasses(!invalid);
  const [search, setSearch] = useState("");
  // A subject has only a handful of classes (even with retakes), so search only helps on the long all-subjects list.
  const searchable = subjectId == null && (query.data?.length ?? 0) > 8;
  const items = invalid ? [] : filterCourseClasses(query.data ?? [], searchable ? search : "", subjectId ?? undefined);
  const searching = searchable && !!search.trim();
  const subjects = useSubjects(subjectId != null);
  const subject = subjectId == null ? undefined : subjects.data?.find(item => item.subject_id === subjectId);
  const subjectName = subjectId == null ? undefined
    : subject?.name || query.data?.find(item => item.subject_id === subjectId)?.subject_name;
  if (invalid) return <><Stack.Screen options={{ title: "Lớp học phần" }} /><ScreenContainer>
    <EmptyState title="Mã môn học không hợp lệ" description="Quay lại danh mục để chọn môn học." />
    <AppButton title="Về danh mục" onPress={() => router.replace("/(tabs)/questions")} />
  </ScreenContainer></>;
  return <><Stack.Screen options={{ title: "Lớp học phần của tôi" }} />
    <CatalogList query={query} items={items} header={<View style={{ gap: 17 }}>
      <Eyebrow>{subjectId != null && subject?.code ? `LỚP HỌC PHẦN · ${subject.code}` : "LỚP HỌC PHẦN ĐANG THAM GIA"}</Eyebrow>
      <Text accessibilityRole="header" style={{ ...typography.heading, color: c.textPrimary }}>{subjectName ?? (subjectId != null ? "Lớp học phần của môn" : "Lớp học phần của tôi")}</Text>
      <Text style={{ ...typography.body, color: c.textMuted }}>{subjectId != null ? "Các lớp bạn tham gia của môn này, gồm cả học kỳ hiện tại và các học kỳ trước." : "Chọn một lớp để xem thông tin. Danh sách gồm cả học kỳ hiện tại và lịch sử."}</Text>
      <SelectedSummary subjectId={subjectId ?? undefined} />
      {searchable && <AppTextInput label="Tìm lớp" placeholder="Mã lớp, môn học hoặc học kỳ…" value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} />}
    </View>}
      renderItem={item => <CourseClassCard item={item} />} itemKey={(item, index) => `${item.course_class_id ?? "class"}:${index}`}
      emptyTitle={invalid ? "Mã môn học không hợp lệ" : searching ? "Không tìm thấy lớp phù hợp" : subjectId != null ? "Bạn chưa tham gia lớp nào của môn này" : "Chưa có lớp trong danh sách"}
      emptyDescription={invalid ? "Quay lại danh mục để chọn môn học." : searching ? "Thử đổi từ khóa tìm kiếm." : subjectId != null ? "Khi giảng viên thêm bạn vào một lớp của môn này, lớp sẽ hiện ở đây. Kéo xuống để tải lại." : "Kéo xuống để tải lại. Chỉ các lớp bạn tham gia mới xuất hiện ở đây."} />
  </>;
}
