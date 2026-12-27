import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton, AppCard, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { Icon, MotionView, type IconName } from "@/components/design";
import { Chip } from "@/components/Chip";
import { useState } from "react";
import { useNetworkStore } from "@/store/network.store";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { notificationDestination, notificationLabels, uniqueNotifications, type Notification } from "./model";
import { useDiscoveryOwner, useNotifications, useReadNotifications } from "./queries";
import { discoveryError } from "./service";
import { formatDateTime, formatRelativeTime } from "@/utils/date-time";
import { canDisplayCachedRead } from "@/api/cache-access";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";
export function NotificationEntry({ compact = false }: { compact?: boolean } = {}) {
  const query = useNotifications(); const count = query.isError ? null : query.data?.pages[0]?.unread_count; const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={`Thông báo${count != null ? `, ${count} chưa đọc` : ""}`} onPress={() => router.push("/notifications")}
    style={({ pressed }) => ({ minHeight: 48, minWidth: 48, padding: 14, borderRadius: 10, backgroundColor: pressed ? c.surfaceMuted : compact ? "transparent" : c.surface, borderWidth: compact ? 0 : 0.5, borderColor: c.border, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 })}>
    <Icon name="bell" size={20} color={c.primaryDark} />{!compact && <Text style={{ color: c.textPrimary, flex: 1, fontWeight: "600" }}>Thông báo</Text>}
    {count != null && count > 0 && <View style={{ ...(compact ? { position: "absolute", top: 4, right: 2 } as const : {}), minWidth: 17, minHeight: 17, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: c.danger, paddingHorizontal: 4, paddingVertical: 1 }}><Text style={{ color: c.textOnDanger, fontSize: 10, fontWeight: "600", lineHeight: 15 }}>{count > 99 ? "99+" : count}</Text></View>}
  </Pressable>;
}
type Tone = "primary" | "success" | "warning" | "danger" | "info" | "accent";
const typeStyles: Record<NonNullable<Notification["type"]>, { icon: IconName; tone: Tone }> = {
  FRIEND_REQUEST: { icon: "groupAdd", tone: "info" }, NEW_COMMENT: { icon: "comment", tone: "primary" },
  COMMENT_REPLY: { icon: "reply", tone: "primary" }, FRIEND_ACCEPTED: { icon: "groupAdd", tone: "success" },
  QUESTION_APPROVED: { icon: "check", tone: "success" }, EARNED_BADGE: { icon: "medal", tone: "warning" },
  BADGE_REVOKED: { icon: "medal", tone: "danger" }, QUESTION_ERROR_REPORTED: { icon: "warning", tone: "warning" }, QUESTION_ERROR_PENALTY: { icon: "warning", tone: "danger" },
  GAME5_SEMESTER_RECAP: { icon: "trophy", tone: "accent" }, LEADERBOARD_HONOR: { icon: "trophy", tone: "warning" },
  REPORT_REVIEWED: { icon: "check", tone: "info" }, MODERATION_NOTICE: { icon: "info", tone: "danger" },
};
function useTypeStyle(item: Notification) {
  const { colors: c } = useAppTheme();
  const style = item.type ? typeStyles[item.type] : { icon: "bell" as IconName, tone: "primary" as Tone };
  const color = { primary: c.primaryDark, success: c.success, warning: c.warning, danger: c.danger, info: c.info, accent: c.accent }[style.tone] ?? c.primaryDark;
  return { icon: style.icon, color };
}
/** Actor avatar with the notification kind as a small coloured badge (or the kind alone when there is no actor). */
function NotificationAvatar({ item, size = 52 }: { item: Notification; size?: number }) {
  const { colors: c } = useAppTheme();
  const { icon, color } = useTypeStyle(item);
  const badge = Math.round(size * 0.44);
  return <View accessible={false} importantForAccessibility="no-hide-descendants">
    {item.actor ? <Avatar name={item.actor.full_name ?? ""} uri={item.actor.avatar_url} frameUri={item.actor.frame_url} size={size} />
      : <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}>
        <Icon name={icon} size={size * 0.45} color={color} /></View>}
    {item.actor && <View style={{ position: "absolute", right: -3, bottom: -3, width: badge, height: badge, borderRadius: badge / 2, borderWidth: 2, borderColor: c.background,
      alignItems: "center", justifyContent: "center", backgroundColor: color }}><Icon name={icon} size={badge * 0.5} color={c.onHero} /></View>}
  </View>;
}
function NotificationRow({ item, onPress }: { item: Notification; title: string; disabled?: boolean; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  const { color } = useTypeStyle(item);
  const unread = !item.read_at;
  const kind = item.type ? notificationLabels[item.type] : "Thông báo";
  const time = formatRelativeTime(item.created_at);
  return <Pressable accessibilityRole="button" onPress={onPress}
    accessibilityLabel={[unread && "Chưa đọc", kind, item.title, item.body, time].filter(Boolean).join(". ")}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 18,
      backgroundColor: pressed ? c.surfaceMuted : unread ? c.primarySoft : "transparent" })}>
    <NotificationAvatar item={item} />
    <View style={{ flex: 1, gap: 3 }}>
      <Text numberOfLines={3} style={{ color: c.textPrimary, fontSize: 15, lineHeight: 20 }}>
        <Text style={{ fontWeight: unread ? "800" : "600" }}>{item.title ?? kind}</Text>
        {item.body ? <Text style={{ color: unread ? c.textPrimary : c.textSecondary }}>{" " + item.body}</Text> : null}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={{ color, fontSize: 12, fontWeight: "700" }}>{kind}</Text>
        {time && <Text style={{ color: unread ? c.primaryDark : c.textMuted, fontSize: 12, fontWeight: unread ? "700" : "400" }}>· {time}</Text>}
      </View>
    </View>
    {unread && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primaryDark }} />}
  </Pressable>;
}
function NotificationContent({ item }: { item: Notification }) {
  const { colors: c, typography } = useAppTheme();
  const { color } = useTypeStyle(item);
  const time = formatDateTime(item.created_at);
  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <NotificationAvatar item={item} size={48} />
      <View style={{ flex: 1, gap: 2 }}>
        {item.actor?.full_name && <Text numberOfLines={1} style={{ color: c.textPrimary, fontWeight: "700", fontSize: 15 }}>{item.actor.full_name}</Text>}
        <Text style={{ color, fontWeight: "700", fontSize: 12 }}>{item.type ? notificationLabels[item.type] : "Thông báo"} · <Text style={{ color: c.textMuted, fontWeight: "400" }}>{item.read_at ? "Đã đọc" : "Chưa đọc"}</Text></Text>
      </View>
    </View>
    <Text style={{ ...typography.heading, color: c.textPrimary }}>{item.title ?? "Thông báo"}</Text>
    {!!item.body && <Text style={{ color: c.textPrimary, lineHeight: 23 }}>{item.body}</Text>}
    {time && <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="clock" size={13} color={c.textMuted} /><Text style={{ color: c.textMuted, fontSize: 13 }}>{time}</Text></View>}
  </View>;
}
export default function NotificationsScreen() {
  const owner = useDiscoveryOwner(); return owner ? <NotificationList key={owner} owner={owner} /> : <LoadingState />;
}
function NotificationList({ owner }: { owner: string }) {
  const top = useBackToTop();
  const query = useNotifications(); const mutation = useReadNotifications(owner); const { colors: c } = useAppTheme(); const online = useNetworkStore(s => s.online);
  const offline = online === false;
  const all = canDisplayCachedRead(query.error) ? uniqueNotifications(query.data?.pages ?? []) : [];
  const [onlyUnread, setOnlyUnread] = useState(false);
  const items = onlyUnread ? all.filter(item => !item.read_at) : all;
  const unreadCount = canDisplayCachedRead(query.error) ? query.data?.pages[0]?.unread_count : undefined;
  const open = (item: Notification) => {
    if (questionBankScope() !== owner) return;
    const notificationId = item.notification_id;
    const destination = offline ? null : notificationDestination(item);
    if (destination) router.push(destination);
    else if (notificationId != null) router.push({ pathname: "/notifications/detail", params: { notificationId: String(notificationId) } });
    const alreadyMarking = mutation.isPending && mutation.variables?.notificationId === notificationId;
    if (notificationId != null && !item.read_at && !alreadyMarking) mutation.mutate({ notificationId });
  };
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <FlatList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} data={items} contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 28, gap: 4, flexGrow: 1 }}
    keyExtractor={(item, i) => `${item.notification_id ?? "missing"}:${i}`}
    refreshControl={<RefreshControl enabled={!offline} refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => { if (!offline && !query.isFetching) void query.refetch(); }} tintColor={c.primaryDark} />}
    onEndReached={() => { if (!offline && query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }}
    ListHeaderComponent={<View style={{ gap: 10, paddingHorizontal: 4, paddingBottom: 6 }}>
      {offline && <Feedback tone="info" message="Không có kết nối mạng. Vẫn mở được thông báo đã tải; trạng thái đã đọc sẽ đồng bộ khi có mạng." />}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Chip title="Tất cả thông báo" label="Tất cả" selected={!onlyUnread} onPress={() => setOnlyUnread(false)} />
        <Chip title="Chỉ thông báo chưa đọc" label="Chưa đọc" count={unreadCount ?? undefined} selected={onlyUnread} onPress={() => setOnlyUnread(true)} />
        <View style={{ flex: 1 }} />
        <AppButton compact iconOnly icon="check" title="Đánh dấu tất cả đã đọc" variant="ghost" disabled={offline || mutation.isPending || !all.some(item => !item.read_at)} loading={mutation.isPending && !mutation.isPaused && mutation.variables?.notificationId == null} onPress={() => mutation.mutate({})} />
        <AppButton compact iconOnly icon="settings" title="Cài đặt thông báo" variant="ghost" onPress={() => router.push("/settings/notifications")} />
      </View>
      <Text accessibilityLiveRegion="polite" style={{ color: c.textMuted, fontSize: 12 }}>{unreadCount == null ? "Kéo xuống để làm mới" : unreadCount > 0 ? `Bạn có ${unreadCount} thông báo chưa đọc · chạm để mở` : "Bạn đã đọc hết thông báo"}</Text>
      {mutation.error && <Feedback message={discoveryError(mutation.error)} tone="error" />}
      {query.error && <ErrorState message={discoveryError(query.error)} onRetry={offline ? undefined : () => { if (!query.isFetching) void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}
    </View>}
    renderItem={({ item, index }) => <MotionView animate={index < 8} delay={index * 35}><NotificationRow item={item} title="Mở thông báo" disabled={item.notification_id == null && (offline || !notificationDestination(item))} onPress={() => open(item)} /></MotionView>}
    ListEmptyComponent={online !== true && !query.data ? <EmptyState title="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." /> : query.isPending ? <LoadingState /> : query.error ? undefined
      : onlyUnread && all.length ? <EmptyState title="Không còn thông báo chưa đọc" description="Bạn đã xem hết. Chọn Tất cả để xem lại thông báo cũ." /> : <EmptyState title="Chưa có thông báo" description="Lời mời kết bạn, bình luận, câu hỏi được duyệt và huy hiệu sẽ hiện ở đây." />}
    ListFooterComponent={query.hasNextPage ? <AppButton title="Tải thêm thông báo" variant="ghost" loading={query.isFetchingNextPage} disabled={offline || query.isFetching} onPress={() => void query.fetchNextPage()} /> : undefined} />
    <BackToTopButton visible={top.show} onPress={top.scrollTop} />
  </SafeAreaView>;
}
export function NotificationDetailScreen() {
  const owner = useDiscoveryOwner();
  return owner ? <NotificationDetail key={owner} owner={owner} /> : <LoadingState />;
}
function NotificationDetail({ owner }: { owner: string }) {
  const params = useLocalSearchParams<{ notificationId?: string | string[] }>(); const id = routeId(params.notificationId);
  const query = useNotifications(); const mutation = useReadNotifications(owner); const { colors: c } = useAppTheme();
  const offline = useNetworkStore(s => s.online) === false;
  const item = canDisplayCachedRead(query.error) ? uniqueNotifications(query.data?.pages ?? []).find(n => n.notification_id === id) : undefined;
  const destination = item ? notificationDestination(item) : null;
  return <ScreenContainer>{item ? <AppCard><NotificationContent item={item} />
    {!!item.metadata?.confirmed_questions?.length && <View style={{ gap: 8 }}>
      <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.3 }}>CÂU HỎI LIÊN QUAN</Text>
      {item.metadata.confirmed_questions.map((q, i) => <View key={`${q.question_id}:${i}`} style={{ flexDirection: "row", gap: 10, alignItems: "center", padding: 12, borderRadius: 14, backgroundColor: c.surfaceMuted }}>
        <View style={{ flex: 1, gap: 2 }}>
          {!!q.subject_name && <Text style={{ color: c.primaryDark, fontSize: 12, fontWeight: "700" }}>{q.subject_name}</Text>}
          {!!q.question_snippet && <Text numberOfLines={2} style={{ color: c.textPrimary }}>{q.question_snippet}</Text>}
        </View>
        {q.points != null && <Text style={{ color: q.points < 0 ? c.danger : c.success, fontWeight: "800" }}>{q.points > 0 ? "+" : ""}{q.points} điểm</Text>}
      </View>)}
    </View>}
    {offline && <Feedback tone="info" message="Bạn đang xem thông báo đã tải." />}
    {destination && <AppButton title="Mở tài nguyên liên quan" onPress={() => router.push(destination)} />}
    {!item.read_at && id != null && <AppButton icon="check" title="Đánh dấu đã đọc" disabled={offline || mutation.isPending} loading={mutation.isPending && !mutation.isPaused} onPress={() => mutation.mutate({ notificationId: id })} />}
    <Feedback message={mutation.error ? discoveryError(mutation.error) : null} tone="error" />
  </AppCard> : offline ? <EmptyState title="Thông báo chưa được tải" description="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." />
    : query.isPending ? <LoadingState /> : query.error ? <ErrorState message={discoveryError(query.error)} onRetry={() => void query.refetch()} /> : <EmptyState title="Thông báo chưa có trong danh sách đã tải" description="Mở danh sách thông báo và kéo xuống để tìm." />}
    {!item && <AppButton icon="bell" title="Danh sách thông báo" variant="ghost" onPress={() => router.replace("/notifications")} />}
  </ScreenContainer>;
}
