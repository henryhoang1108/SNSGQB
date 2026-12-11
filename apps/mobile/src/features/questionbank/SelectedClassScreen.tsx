import { canDisplayCachedRead } from "@/api/cache-access";
import { useEffect } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { SemesterBadge } from "./components";
import { routeId } from "./model";
import { catalogErrorMessage, useEnrolledCourseClasses } from "./queries";
import { questionBankScope, useCourseClassSelection } from "./selection.store";

export default function SelectedClassScreen() {
  const { colors: c } = useAppTheme();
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
    {id == null ? <EmptyState title="Mã lớp không hợp lệ" description="Quay lại danh sách để chọn lớp." />
      : query.isPending ? <LoadingState />
      : query.error && (!query.data || !canDisplayCachedRead(query.error)) ? <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />
      : !item ? <EmptyState title="Không tìm thấy lớp học phần" description="Lớp không có trong danh sách tham gia hiện tại của bạn. Vui lòng chọn lại." />
      : <>
        <View style={{ borderRadius: 22, padding: 18, gap: 12, backgroundColor: c.hero, overflow: "hidden" }}>
          <View pointerEvents="none" style={{ position: "absolute", right: -50, top: -60, width: 170, height: 170, borderRadius: 85, backgroundColor: c.heroShape, opacity: 0.55 }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="check" size={13} color={c.heroMuted} />
            <Text style={{ color: c.heroMuted, fontSize: 11, fontWeight: "700", letterSpacing: 1 }}>LỚP ĐANG CHỌN{item.subject_code ? ` · ${item.subject_code}` : ""}</Text>
          </View>
          <Text accessibilityRole="header" style={{ color: c.onHero, fontSize: 26, lineHeight: 32, fontWeight: "700", letterSpacing: -0.5 }}>{item.class_code ?? "Lớp học phần"}</Text>
          {(item.subject_name || item.subject_id != null) && <Text style={{ color: c.onHero, fontSize: 15, opacity: 0.9 }}>{item.subject_name || "Môn học"}</Text>}
          {(item.semester_name || item.semester_id != null) && <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="calendar" size={13} color={c.heroMuted} />
            <Text style={{ color: c.heroMuted, fontSize: 13 }}>{item.semester_name || "Học kỳ"}{item.active_semester ? " · đang diễn ra" : item.active_semester === false ? " · đã kết thúc" : ""}</Text>
          </View>}
        </View>
        <AppCard style={{ padding: 16, gap: 12, borderRadius: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}><Icon name="edit" size={20} color={c.primaryDark} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: "700" }}>Đóng góp câu hỏi</Text>
              <Text style={{ color: c.textMuted, fontSize: 13, lineHeight: 18 }}>Soạn câu hỏi cho môn này để giảng viên duyệt và đưa vào ngân hàng.</Text>
            </View>
          </View>
          {item.can_propose !== true && <Feedback tone="info" message={item.can_propose === false ? "Lớp này hiện không nhận đề xuất câu hỏi."
            : "Chưa rõ lớp này có nhận đề xuất không. Kéo xuống để tải lại hoặc hỏi giảng viên."} />}
          <AppButton icon="edit" title="Đề xuất câu hỏi" disabled={item.can_propose !== true || !!query.error} onPress={() => router.push("/question/propose")} />
        </AppCard>
        {!query.error && item.subject_id != null && <AppButton icon="play" title="Video môn học" variant="secondary" onPress={() => router.push({ pathname: "/social/videos", params: { subjectId: String(item.subject_id) } })} />}
      </>}
    <AppButton title="Chọn lớp khác" variant="ghost" onPress={() => router.replace("/question/classes")} />
  </ScreenContainer></>;
}
