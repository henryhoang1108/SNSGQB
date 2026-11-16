import type { ReactElement } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { UseQueryResult } from "@tanstack/react-query";
import { router } from "expo-router";
import { AppCard, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { Icon, MotionView } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import type { CourseClass, Subject } from "./model";
import { catalogErrorMessage } from "./queries";
import { questionBankScope, useCourseClassSelection } from "./selection.store";
import { softSurface } from "@/theme/surfaces";

export function DemoNotice() {
  const { colors: c } = useAppTheme();
  return DEMO_MODE ? <View style={{ flexDirection: "row", gap: 8, padding: 12, borderRadius: 13, backgroundColor: c.primarySoft }}>
    <Icon name="sparkle" color={c.primaryDark} size={15} /><Text style={{ flex: 1, fontSize: 12, lineHeight: 19, color: c.textPrimary }}>Dữ liệu mẫu · Chế độ demo không gọi API và không gửi đề xuất.</Text>
  </View> : null;
}
export function CatalogList<T>({ query, items, header, renderItem, itemKey, emptyTitle, emptyDescription, fullSafeArea = false, transitionKey = "catalog" }: {
  query: UseQueryResult<T[], Error>; items: T[]; header: ReactElement;
  renderItem: (item: T) => ReactElement; itemKey: (item: T, index: number) => string;
  emptyTitle: string; emptyDescription: string; fullSafeArea?: boolean; transitionKey?: string;
}) {
  const { colors: c } = useAppTheme();
  return <SafeAreaView edges={fullSafeArea ? ["top", "bottom"] : ["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList data={items} keyExtractor={itemKey} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 12, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} colors={[c.primaryDark]} />}
      ListHeaderComponent={<View style={{ gap: 20, paddingBottom: 6 }}>{header}
        {query.error && <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />}
      </View>}
      ListEmptyComponent={query.isPending ? <LoadingState message="Đang tải danh sách…" /> : query.error ? undefined : <AppCard style={{ padding: 0 }}><EmptyState title={emptyTitle} description={emptyDescription} /></AppCard>}
      renderItem={({ item }) => <MotionView trigger={transitionKey}>{renderItem(item)}</MotionView>} />
  </SafeAreaView>;
}
export function SubjectCard({ item }: { item: Subject }) {
  const { colors: c, isDark } = useAppTheme();
  const disabled = item.subject_id == null;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Xem môn ${item.name ?? item.code ?? "chưa có tên"}`} accessibilityState={{ disabled }} disabled={disabled}
    onPress={() => router.push({ pathname: "/question/subject", params: { subjectId: String(item.subject_id) } })}
    style={({ pressed }) => ({ ...softSurface(c, isDark), backgroundColor: c.surface, borderRadius: 8,
      padding: 18, flexDirection: "row", gap: 13, alignItems: "center", opacity: pressed ? 0.75 : 1 })}>
    <View style={{ width: 38, height: 42, borderRadius: 10, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}><Icon name="book" color={c.primaryDark} size={21} /></View>
    <View style={{ flex: 1, gap: 6 }}>
      {item.code && <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1, color: c.primaryDark }}>{item.code}</Text>}
      <Text style={{ fontSize: 16, lineHeight: 23, fontWeight: "600", color: c.textPrimary }}>{item.name || "Chưa có tên môn học"}</Text>
      {disabled && <Text style={{ fontSize: 11, color: c.textMuted }}>Thiếu mã định danh, chưa thể mở</Text>}
    </View><Icon name="chevron" size={16} color={c.textMuted} />
  </Pressable>;
}
export function SemesterBadge({ item }: { item: CourseClass }) {
  const { colors: c } = useAppTheme();
  if (item.active_semester == null) return null;
  return <View style={{ alignSelf: "flex-start", backgroundColor: item.active_semester ? c.primarySoft : c.surfaceMuted, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 }}>
    <Text style={{ color: item.active_semester ? c.primaryDark : c.textMuted, fontSize: 10, fontWeight: "600" }}>{item.active_semester ? "Học kỳ hiện tại" : "Học kỳ lịch sử"}</Text>
  </View>;
}
export function CourseClassCard({ item }: { item: CourseClass }) {
  const { colors: c, isDark } = useAppTheme();
  const scope = questionBankScope();
  const selected = useCourseClassSelection(s => s.owner === scope ? s.selected : null);
  const select = useCourseClassSelection(s => s.select);
  const checked = item.course_class_id != null && selected?.course_class_id === item.course_class_id;
  const disabled = item.course_class_id == null;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected: checked }} disabled={disabled}
    accessibilityLabel={`Chọn lớp ${item.class_code ?? item.course_class_id ?? "chưa có mã"}, ${item.subject_name ?? "chưa có tên môn"}`}
    onPress={() => {
      if (!scope || scope !== questionBankScope()) return;
      select(item, scope);
      router.push({ pathname: "/question/selected", params: { courseClassId: String(item.course_class_id) } });
    }} style={({ pressed }) => ({ ...softSurface(c, isDark), backgroundColor: c.surface, borderColor: checked ? c.primaryDark : isDark ? c.divider : c.surface,
      borderRadius: 12, padding: 16, gap: 12, opacity: pressed ? 0.75 : 1 })}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.primarySoft, justifyContent: "center", alignItems: "center" }}><Icon name={checked ? "check" : "people"} color={c.primaryDark} size={18} /></View>
      <View style={{ flex: 1, gap: 3 }}><Text style={{ fontSize: 16, lineHeight: 23, color: c.textPrimary, fontWeight: "700" }}>{item.class_code || (item.course_class_id != null ? `Lớp #${item.course_class_id}` : "Lớp chưa có mã")}</Text>
        {item.subject_code && <Text style={{ fontSize: 10, color: c.textMuted }}>{item.subject_code}</Text>}
      </View><Icon name="chevron" color={c.textMuted} size={16} />
    </View>
    {(item.subject_name || item.subject_id != null) && <Text style={{ color: c.textPrimary, fontSize: 14, lineHeight: 22 }}>{item.subject_name || `Môn học #${item.subject_id}`}</Text>}
    {(item.semester_name || item.semester_id != null) && <Text style={{ color: c.textMuted, fontSize: 12 }}>{item.semester_name || `Học kỳ #${item.semester_id}`}</Text>}
    <SemesterBadge item={item} />
    <Text style={{ fontSize: 11, color: c.primaryDark }}>{disabled ? "Thiếu mã định danh, chưa thể chọn" : checked ? "Đã chọn · Xem thông tin lớp" : "Chọn lớp học phần này"}</Text>
  </Pressable>;
}
export function SelectedSummary() {
  const { colors: c } = useAppTheme();
  const scope = questionBankScope();
  const selected = useCourseClassSelection(s => s.owner === scope ? s.selected : null);
  if (!selected) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel="Xem lớp học phần đã chọn"
    onPress={() => router.push({ pathname: "/question/selected", params: { courseClassId: String(selected.course_class_id) } })}
    style={{ padding: 14, borderRadius: 16, backgroundColor: c.primarySoft, flexDirection: "row", alignItems: "center", gap: 10 }}>
    <Icon name="check" size={18} color={c.primaryDark} /><View style={{ flex: 1, gap: 3 }}>
      <Text style={{ color: c.primaryDark, fontSize: 10, fontWeight: "700" }}>LỚP ĐÃ CHỌN</Text>
      <Text style={{ color: c.textPrimary, fontSize: 13, lineHeight: 19 }}>{selected.class_code ?? `Lớp #${selected.course_class_id}`}{selected.subject_name ? ` · ${selected.subject_name}` : ""}</Text>
    </View><Icon name="chevron" size={16} color={c.primaryDark} />
  </Pressable>;
}
