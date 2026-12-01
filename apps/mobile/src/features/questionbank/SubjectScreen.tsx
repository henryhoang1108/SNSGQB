import { canDisplayCachedRead } from "@/api/cache-access";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Text } from "react-native";
import { AppButton, AppCard, EmptyState, ErrorState, LoadingState, ScreenContainer } from "@/components/ui";
import { Eyebrow } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { routeId } from "./model";
import { catalogErrorMessage, useSubjects } from "./queries";
import { SubjectTopics } from "./SubjectTopics";

export default function SubjectScreen() {
  const { colors: c, typography } = useAppTheme();
  const params = useLocalSearchParams<{ subjectId?: string | string[] }>();
  const id = routeId(params.subjectId);
  const role = useAuthStore(s => s.user?.role);
  const query = useSubjects(id != null);
  const subject = query.data?.find(item => item.subject_id === id);
  return <><Stack.Screen options={{ title: "Thông tin môn học" }} /><ScreenContainer>
    {query.error && query.data && canDisplayCachedRead(query.error) && <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />}
    {id == null ? <EmptyState title="Mã môn học không hợp lệ" description="Quay lại danh mục để chọn môn học." />
      : query.isPending ? <LoadingState />
      : query.error && (!query.data || !canDisplayCachedRead(query.error)) ? <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      : !subject ? <EmptyState title="Không tìm thấy môn học" description="Môn học không có trong danh mục hiện tại." />
      : <><AppCard><Eyebrow>THÔNG TIN MÔN HỌC</Eyebrow>
        {subject.code && <Text style={{ color: c.primaryDark, fontWeight: "700", fontSize: 13 }}>{subject.code}</Text>}
        <Text accessibilityRole="header" style={{ ...typography.heading, color: c.textPrimary }}>{subject.name || "Chưa có tên môn học"}</Text>
        <Text style={{ color: c.textMuted, lineHeight: 22 }}>Xem các lớp học phần bạn đang tham gia của môn này để chọn lớp phù hợp.</Text>
        {!query.error && <AppButton icon="people" title="Lớp học phần của tôi" onPress={() => router.push({ pathname: "/question/classes", params: { subjectId: String(subject.subject_id) } })} />}
        {!query.error && <AppButton icon="play" title="Video bài giảng" variant="secondary" onPress={() => router.push({ pathname: "/social/videos", params: { subjectId: String(subject.subject_id) } })} />}
      </AppCard>
      {!query.error && <SubjectTopics subjectId={id} />}
      {!query.error && role === "LECTURER" && <AppButton icon="edit" title="Quản lý chủ đề" variant="secondary"
        onPress={() => router.push({ pathname: "/question/manage-topics", params: { subjectId: String(id) } })} />}
      </>}
    <AppButton title="Về danh mục môn học" variant="secondary" onPress={() => router.replace("/(tabs)/questions")} />
  </ScreenContainer></>;
}
