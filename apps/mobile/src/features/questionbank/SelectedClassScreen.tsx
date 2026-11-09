import { useEffect } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Eyebrow, Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { DemoNotice, SemesterBadge } from "./components";
import { routeId } from "./model";
import { catalogErrorMessage, useEnrolledCourseClasses } from "./queries";
import { questionBankScope, useCourseClassSelection } from "./selection.store";

export default function SelectedClassScreen() {
  const { colors: c, typography } = useAppTheme();
  const params = useLocalSearchParams<{ courseClassId?: string | string[] }>();
  const id = routeId(params.courseClassId);
  const query = useEnrolledCourseClasses(id != null);
  const scope = questionBankScope();
  const item = query.data?.find(row => row.course_class_id === id);
  useEffect(() => {
    if (!scope || scope !== questionBankScope() || id == null || !query.data) return;
    const selection = useCourseClassSelection.getState();
    if (item) selection.select(item, scope);
    else if (selection.owner === scope && selection.selected?.course_class_id === id) selection.clear();
  }, [scope, id, item, query.data]);
  return <><Stack.Screen options={{ title: "Lớp học phần đã chọn" }} /><ScreenContainer>
    <DemoNotice />
    {id == null ? <EmptyState title="Mã lớp không hợp lệ" description="Quay lại danh sách để chọn lớp." />
      : query.isPending ? <LoadingState />
      : query.error ? <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      : !item ? <EmptyState title="Không tìm thấy lớp học phần" description="Lớp không có trong danh sách tham gia hiện tại của bạn. Vui lòng chọn lại." />
      : <>
        <View style={{ flexDirection: "row", gap: 9, alignItems: "center" }}><Icon name="check" color={c.primaryDark} size={20} /><Eyebrow>LỚP HỌC PHẦN ĐÃ CHỌN</Eyebrow></View>
        <AppCard>
          <Text accessibilityRole="header" style={{ ...typography.heading, color: c.textPrimary }}>{item.class_code ?? `Lớp #${item.course_class_id}`}</Text>
          {(item.subject_name || item.subject_id != null) && <Text style={{ ...typography.subheading, color: c.textPrimary }}>{item.subject_name || `Môn học #${item.subject_id}`}</Text>}
          {item.subject_code && <Text style={{ color: c.primaryDark }}>{item.subject_code}</Text>}
          {(item.semester_name || item.semester_id != null) && <Text style={{ color: c.textMuted, lineHeight: 22 }}>Học kỳ: {item.semester_name || `#${item.semester_id}`}</Text>}
          <SemesterBadge item={item} />
          <Text style={{ color: c.textMuted, fontSize: 12 }}>Mã định danh lớp: {item.course_class_id}</Text>
        </AppCard>
        <Feedback tone="info" message={item.can_propose === false ? "Lớp này hiện không được phép đề xuất câu hỏi. Bạn vẫn có thể xem thông tin và chọn lớp khác."
          : item.can_propose === true ? "Lớp này đủ điều kiện đề xuất theo thông tin hiện tại. Bạn có thể mở biểu mẫu để tạo bản nháp."
          : "Chưa xác định quyền đề xuất của lớp này. Hãy tải lại danh sách hoặc liên hệ người quản lý."} />
        <AppButton title="Đề xuất câu hỏi" disabled={item.can_propose !== true} onPress={() => router.push("/question/propose")} />
        <Text style={{ fontSize: 12, lineHeight: 19, color: c.textMuted }}>Lựa chọn được giữ trong phiên hiện tại để tạo bản nháp đề xuất.</Text>
      </>}
    <AppButton title="Chọn lớp khác" variant="secondary" onPress={() => router.replace("/question/classes")} />
  </ScreenContainer></>;
}
