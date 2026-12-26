import { canDisplayCachedRead } from "@/api/cache-access";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { AppButton, EmptyState, ErrorState, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { routeId } from "./model";
import { catalogErrorMessage, useSubjects } from "./queries";
import { SubjectTopics } from "./SubjectTopics";

/** A flat list row (icon · label · hint · chevron), like a settings list, instead of a stack of full-width buttons. */
function ActionRow({ icon, title, hint, last = false, onPress }: { icon: IconName; title: string; hint: string; last?: boolean; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.divider, opacity: pressed ? 0.6 : 1 })}>
    <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}><Icon name={icon} size={18} color={c.primaryDark} /></View>
    <View style={{ flex: 1, gap: 1 }}>
      <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: "600" }}>{title}</Text>
      <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 13 }}>{hint}</Text>
    </View>
    <Icon name="chevron" size={14} color={c.textMuted} />
  </Pressable>;
}

export default function SubjectScreen() {
  const { colors: c } = useAppTheme();
  const params = useLocalSearchParams<{ subjectId?: string | string[] }>();
  const id = routeId(params.subjectId);
  const role = useAuthStore(s => s.user?.role);
  const lecturer = role === "LECTURER";
  const query = useSubjects(id != null);
  const subject = query.data?.find(item => item.subject_id === id);
  const back = <AppButton title="Về danh mục môn học" variant="secondary" onPress={() => router.replace("/(tabs)/questions")} />;
  return <><Stack.Screen options={{ title: subject?.code || "Môn học" }} /><ScreenContainer>
    {query.error && query.data && canDisplayCachedRead(query.error) && <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />}
    {id == null ? <><EmptyState title="Mã môn học không hợp lệ" description="Quay lại danh mục để chọn môn học." />{back}</>
      : query.isPending ? <LoadingState />
      : query.error && (!query.data || !canDisplayCachedRead(query.error)) ? <><ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />{back}</>
      : !subject ? <><EmptyState title="Không tìm thấy môn học" description="Môn học không có trong danh mục hiện tại." />{back}</>
      : <>
        <View style={{ gap: 4 }}>
          {!!subject.code && <Text style={{ color: c.primaryDark, fontSize: 13, fontWeight: "700", letterSpacing: 0.4 }}>{subject.code}</Text>}
          <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 24, lineHeight: 30, fontWeight: "800" }}>{subject.name || "Chưa có tên môn học"}</Text>
        </View>
        {!query.error && <View>
          {lecturer
            ? <ActionRow icon="people" title="Lớp học phần" hint="Lớp bạn phụ trách" onPress={() => router.push("/question/course-classes")} />
            : <ActionRow icon="people" title="Lớp học phần của tôi" hint="Chọn lớp để luyện tập và đề xuất câu hỏi" onPress={() => router.push({ pathname: "/question/classes", params: { subjectId: String(subject.subject_id) } })} />}
          <ActionRow icon="play" title="Video bài giảng" hint="Video giảng viên đã đăng cho môn này" last={!lecturer}
            onPress={() => router.push({ pathname: "/social/videos", params: { subjectId: String(subject.subject_id) } })} />
          {lecturer && <ActionRow icon="edit" title="Quản lý chủ đề" hint="Thêm, đổi tên hoặc ẩn chủ đề" last
            onPress={() => router.push({ pathname: "/question/manage-topics", params: { subjectId: String(id) } })} />}
        </View>}
        {!query.error && <SubjectTopics subjectId={id} />}
      </>}
  </ScreenContainer></>;
}
