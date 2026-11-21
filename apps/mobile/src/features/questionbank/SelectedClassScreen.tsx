import { canDisplayCachedRead } from "@/api/cache-access";
import { useEffect } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Eyebrow, Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { SemesterBadge } from "./components";
import { routeId } from "./model";
import { catalogErrorMessage, useEnrolledCourseClasses } from "./queries";
import { questionBankScope, useCourseClassSelection } from "./selection.store";
import { ProposalHeading } from "./ProposalHeading";

export default function SelectedClassScreen() {
  const { colors: c, typography } = useAppTheme();
  const params = useLocalSearchParams<{ courseClassId?: string | string[] }>();
  const id = routeId(params.courseClassId);
  const query = useEnrolledCourseClasses(id != null);
  const scope = questionBankScope();
  const item = query.data?.find(row => row.course_class_id === id);
  useEffect(() => {
    if (!scope || scope !== questionBankScope() || id == null || !query.data || query.error) return;
    const selection = useCourseClassSelection.getState();
    if (item) selection.select(item, scope);
    else if (selection.owner === scope && selection.selected?.course_class_id === id) selection.clear();
  }, [scope, id, item, query.data, query.error]);
  return <><Stack.Screen options={{ title: "Lớp học phần đã chọn" }} /><ScreenContainer>
    {query.error && query.data && canDisplayCachedRead(query.error) && <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />}
    <ProposalHeading title="Lớp học phần" description="Thông tin lớp và tài liệu môn học." icon="people" />
    {id == null ? <EmptyState title="Mã lớp không hợp lệ" description="Quay lại danh sách để chọn lớp." />
      : query.isPending ? <LoadingState />
      : query.error && (!query.data || !canDisplayCachedRead(query.error)) ? <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />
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
        {item.can_propose !== true && <Feedback tone="info" message={item.can_propose === false ? "Lớp này hiện không được phép đề xuất câu hỏi."
          : "Chưa xác định quyền đề xuất của lớp này. Hãy tải lại danh sách hoặc liên hệ người quản lý."} />}
        <AppButton icon="edit" title="Đề xuất câu hỏi" disabled={item.can_propose !== true || !!query.error} onPress={() => router.push("/question/propose")} />
        {!query.error && item.subject_id != null && <AppButton icon="play" title="Video môn học" variant="secondary" onPress={() => router.push({ pathname: "/social/videos", params: { subjectId: String(item.subject_id) } })} />}
      </>}
    <AppButton title="Chọn lớp khác" variant="secondary" onPress={() => router.replace("/question/classes")} />
  </ScreenContainer></>;
}
