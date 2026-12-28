import { useTabBarInset } from "@/components/TabBarInset";
import type { ReactElement } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { UseQueryResult } from "@tanstack/react-query";
import { router } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";
import { useNetworkStore } from "@/store/network.store";
import { isOfflineError } from "@/utils/errors";
import { Icon, MotionView } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import type { CourseClass, Subject } from "./model";
import { catalogErrorMessage } from "./queries";
import { questionBankScope, useCourseClassSelection } from "./selection.store";
import { softSurface } from "@/theme/surfaces";

export function CatalogList<T>({ query, items, header, renderItem, itemKey, emptyTitle, emptyDescription, emptyAction, fullSafeArea = false, transitionKey = "catalog", onRefresh }: {
  query: UseQueryResult<T[], Error>; items: T[]; header: ReactElement;
  renderItem: (item: T) => ReactElement; itemKey: (item: T, index: number) => string;
  emptyTitle: string; emptyDescription?: string; emptyAction?: { title: string; onPress: () => void }; fullSafeArea?: boolean; transitionKey?: string; onRefresh?: () => void;
}) {
  const tab = useTabBarInset();
  const { colors: c } = useAppTheme();
  const top = useBackToTop();
  const online = useNetworkStore(s => s.online);
  return <SafeAreaView edges={tab.edges(fullSafeArea)} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} data={items} keyExtractor={itemKey} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 + tab.space, gap: 10, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={onRefresh ?? (() => { if (online !== false) void query.refetch(); })} tintColor={c.primaryDark} colors={[c.primaryDark]} />}
      ListHeaderComponent={<View style={{ gap: 16, paddingBottom: 6 }}>{header}
        {query.error && online !== false && !isOfflineError(query.error) && <ErrorState message={catalogErrorMessage(query.error)} onRetry={() => void query.refetch()} />}
      </View>}
      ListEmptyComponent={query.isPending ? <LoadingState message="Đang tải danh sách…" /> : query.error ? undefined : <AppCard style={{ padding: 0, gap: 0 }}><EmptyState title={emptyTitle} description={emptyDescription} />
        {emptyAction && <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}><AppButton compact icon="close" title={emptyAction.title} variant="secondary" onPress={emptyAction.onPress} /></View>}</AppCard>}
      renderItem={({ item, index }) => <MotionView trigger={transitionKey} animate={index < 6} delay={index * 40}>{renderItem(item)}</MotionView>} />
    <BackToTopButton visible={top.show} onPress={top.scrollTop} bottom={18 + tab.space} />
  </SafeAreaView>;
}
/** Stable accent per subject code, so a subject keeps the same colour everywhere. */
function useSubjectTone(key?: string | null) {
  const { colors: c } = useAppTheme();
  const tones = [[c.primarySoft, c.primaryDark], [c.accentSoft, c.accent], [c.surfaceMuted, c.info], [c.accentSoft, c.warning]] as const;
  let hash = 0; for (const ch of key ?? "") hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return tones[hash % tones.length]!;
}
function subjectInitials(code?: string | null, name?: string | null) {
  const letters = (code ?? "").replace(/[^A-Za-z]/g, "");
  if (letters) return letters.slice(0, 3).toUpperCase();
  return (name ?? "?").trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join("").toUpperCase() || "?";
}
export function SubjectCard({ item }: { item: Subject }) {
  const { colors: c, isDark } = useAppTheme();
  const [bg, fg] = useSubjectTone(item.code ?? item.name);
  const disabled = item.subject_id == null;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Xem môn ${item.name ?? item.code ?? "chưa có tên"}`} accessibilityState={{ disabled }} disabled={disabled}
    onPress={() => router.push({ pathname: "/question/subject", params: { subjectId: String(item.subject_id) } })}
    style={({ pressed }) => ({ ...softSurface(c, isDark), backgroundColor: c.surface, borderRadius: 18,
      padding: 14, flexDirection: "row", gap: 14, alignItems: "center", opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
    <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: fg, fontSize: 14, fontWeight: "800", letterSpacing: 0.5 }}>{subjectInitials(item.code, item.name)}</Text>
    </View>
    <View style={{ flex: 1, gap: 3 }}>
      <Text numberOfLines={2} style={{ fontSize: 15, lineHeight: 21, fontWeight: "700", color: c.textPrimary }}>{item.name || "Chưa có tên môn học"}</Text>
      {item.code && <Text style={{ fontSize: 12, color: c.textMuted, fontWeight: "500" }}>{item.code}</Text>}
      {disabled && <Text style={{ fontSize: 11, color: c.textMuted }}>Chưa mở được môn này</Text>}
    </View>
    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.surfaceMuted, alignItems: "center", justifyContent: "center" }}><Icon name="chevron" size={14} color={c.textMuted} /></View>
  </Pressable>;
}
export function SemesterBadge({ item }: { item: CourseClass }) {
  const { colors: c } = useAppTheme();
  if (item.active_semester == null) return null;
  return <View style={{ alignSelf: "flex-start", backgroundColor: item.active_semester ? c.primarySoft : c.surfaceMuted, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 }}>
    <Text style={{ color: item.active_semester ? c.primaryDark : c.textMuted, fontSize: 11, fontWeight: "600" }}>{item.active_semester ? "Kỳ hiện tại" : "Kỳ trước"}</Text>
  </View>;
}
export function CourseClassCard({ item }: { item: CourseClass }) {
  const { colors: c, isDark } = useAppTheme();
  const [bg, fg] = useSubjectTone(item.subject_code ?? item.subject_name);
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
    }} style={({ pressed }) => ({ ...softSurface(c, isDark), backgroundColor: c.surface, borderWidth: checked ? 1.5 : isDark ? 1 : 0, borderColor: checked ? c.primaryDark : c.divider,
      borderRadius: 18, padding: 14, gap: 10, opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: checked ? c.primaryDark : bg, justifyContent: "center", alignItems: "center" }}>
        <Icon name={checked ? "check" : "people"} color={checked ? c.onHero : fg} size={20} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontSize: 16, lineHeight: 22, color: c.textPrimary, fontWeight: "700" }}>{item.class_code || (item.course_class_id != null ? "Lớp học phần" : "Lớp chưa có mã")}</Text>
        {(item.subject_name || item.subject_code) && <Text numberOfLines={1} style={{ fontSize: 13, color: c.textPrimary }}>{item.subject_name || item.subject_code}</Text>}
      </View>
      <SemesterBadge item={item} />
    </View>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.divider }}>
      <Icon name="calendar" size={13} color={c.textMuted} />
      <Text numberOfLines={1} style={{ flex: 1, color: c.textMuted, fontSize: 12 }}>{[item.subject_code, item.semester_name || (item.semester_id != null ? "Học kỳ" : null)].filter(Boolean).join(" · ") || "Chưa rõ học kỳ"}</Text>
      <Text style={{ fontSize: 12, fontWeight: "600", color: disabled ? c.textMuted : c.primaryDark }}>{disabled ? "Chưa chọn được" : checked ? "Đang chọn" : "Chọn lớp"}</Text>
      {!disabled && <Icon name="chevron" size={12} color={c.primaryDark} />}
    </View>
  </Pressable>;
}
/** The class chosen for practice and proposals. On a subject's class list, only a class of that subject is shown. */
export function SelectedSummary({ subjectId }: { subjectId?: number } = {}) {
  const { colors: c } = useAppTheme();
  const scope = questionBankScope();
  const selected = useCourseClassSelection(s => s.owner === scope ? s.selected : null);
  if (!selected || (subjectId != null && selected.subject_id !== subjectId)) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel="Xem lớp học phần đã chọn"
    onPress={() => router.push({ pathname: "/question/selected", params: { courseClassId: String(selected.course_class_id) } })}
    style={{ padding: 14, borderRadius: 16, backgroundColor: c.primarySoft, flexDirection: "row", alignItems: "center", gap: 10 }}>
    <Icon name="check" size={18} color={c.primaryDark} /><View style={{ flex: 1, gap: 3 }}>
      <Text style={{ color: c.primaryDark, fontSize: 10, fontWeight: "700" }}>LỚP ĐÃ CHỌN</Text>
      <Text style={{ color: c.textPrimary, fontSize: 13, lineHeight: 19 }}>{selected.class_code ?? "Lớp học phần"}{selected.subject_name ? ` · ${selected.subject_name}` : ""}</Text>
    </View><Icon name="chevron" size={16} color={c.primaryDark} />
  </Pressable>;
}
