import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppButton, AppCard, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { Icon } from "@/components/design";
import { useNetworkStore } from "@/store/network.store";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { notificationDestination, notificationLabels, uniqueNotifications, type Notification } from "./model";
import { useDiscoveryOwner, useNotifications, useReadNotifications } from "./queries";
import { discoveryError } from "./service";
import { formatDateTime } from "@/utils/date-time";
import { canDisplayCachedRead } from "@/api/cache-access";
export function NotificationEntry({ compact = false }: { compact?: boolean } = {}) {
  const query = useNotifications(); const count = query.isError ? null : query.data?.pages[0]?.unread_count; const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={`Thông báo${count != null ? `, ${count} chưa đọc` : ""}`} onPress={() => router.push("/notifications")}
    style={({ pressed }) => ({ minHeight: 48, minWidth: 48, padding: 14, borderRadius: 10, backgroundColor: pressed ? c.surfaceMuted : compact ? "transparent" : c.surface, borderWidth: compact ? 0 : 0.5, borderColor: c.border, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 })}>
    <Icon name="bell" size={20} color={c.primaryDark} />{!compact && <Text style={{ color: c.textPrimary, flex: 1, fontWeight: "600" }}>Thông báo</Text>}
    {count != null && count > 0 && <View style={{ ...(compact ? { position: "absolute", top: 4, right: 2 } as const : {}), minWidth: 17, minHeight: 17, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: c.danger, paddingHorizontal: 4, paddingVertical: 1 }}><Text style={{ color: c.textOnDanger, fontSize: 10, fontWeight: "600", lineHeight: 15 }}>{count > 99 ? "99+" : count}</Text></View>}
  </Pressable>;
}
function NotificationContent({ item }: { item: Notification }) {
  const { colors: c, typography } = useAppTheme();
  return <View style={{ gap: 10 }}>
    <Text style={{ color: c.primaryDark }}>{item.type ? notificationLabels[item.type] : "Thông báo"} · {item.read_at ? "Đã đọc" : "Chưa đọc"}</Text>
    {item.actor && <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Avatar name={item.actor.full_name ?? ""} uri={item.actor.avatar_url} size={36} /><Text style={{ color: c.textPrimary, flex: 1 }}>{item.actor.full_name}</Text></View>}
    <Text style={{ ...typography.heading, color: c.textPrimary }}>{item.title ?? "Thông báo"}</Text>
    {!!item.body && <Text style={{ color: c.textPrimary, lineHeight: 23 }}>{item.body}</Text>}
    {formatDateTime(item.created_at) && <Text style={{ color: c.textMuted }}>{formatDateTime(item.created_at)}</Text>}
  </View>;
}
export default function NotificationsScreen() {
  const owner = useDiscoveryOwner(); return owner ? <NotificationList key={owner} owner={owner} /> : <LoadingState />;
}
function NotificationList({ owner }: { owner: string }) {
  const query = useNotifications(); const mutation = useReadNotifications(owner); const { colors: c } = useAppTheme(); const online = useNetworkStore(s => s.online);
  const offline = online === false;
  const items = canDisplayCachedRead(query.error) ? uniqueNotifications(query.data?.pages ?? []) : [];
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
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList data={items} contentContainerStyle={{ padding: 20, gap: 14, flexGrow: 1 }}
    keyExtractor={(item, i) => `${item.notification_id ?? "missing"}:${i}`}
    refreshControl={<RefreshControl enabled={!offline} refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => { if (!offline && !query.isFetching) void query.refetch(); }} tintColor={c.primaryDark} />}
    onEndReached={() => { if (!offline && query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage(); }}
    ListHeaderComponent={<View style={{ gap: 12 }}>
      {offline && <Feedback tone="info" message="Bạn vẫn có thể mở thông báo đã tải. App sẽ đồng bộ trạng thái đã đọc khi có mạng." />}
      <Text accessibilityLiveRegion="polite" style={{ color: c.textMuted }}>{canDisplayCachedRead(query.error) && query.data?.pages[0]?.unread_count != null ? `${query.data.pages[0].unread_count} thông báo chưa đọc` : "Số chưa đọc: chưa xác định"}</Text>
      <AppButton icon="check" title="Đánh dấu tất cả đã đọc" variant="secondary" disabled={offline || mutation.isPending || !items.length} loading={mutation.isPending && !mutation.isPaused && mutation.variables?.notificationId == null} onPress={() => mutation.mutate({})} />
      {mutation.error && <Feedback message={discoveryError(mutation.error)} tone="error" />}
      {query.error && <ErrorState message={discoveryError(query.error)} onRetry={offline ? undefined : () => { if (!query.isFetching) void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}
    </View>}
    renderItem={({ item }) => <AppCard><NotificationContent item={item} />
      {(item.notification_id != null || (!offline && notificationDestination(item))) &&
        <AppButton icon="bell" title="Mở thông báo" variant="secondary" onPress={() => open(item)} />}
      {!item.read_at && item.notification_id != null && <AppButton icon="check" title="Đánh dấu đã đọc" variant="ghost" loading={mutation.isPending && !mutation.isPaused && mutation.variables?.notificationId === item.notification_id} disabled={offline || mutation.isPending} onPress={() => mutation.mutate({ notificationId: item.notification_id! })} />}
    </AppCard>}
    ListEmptyComponent={online !== true && !query.data ? <EmptyState title="Cần kết nối mạng để tải thông báo" /> : query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Chưa có thông báo" />}
    ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm thông báo" loading={query.isFetchingNextPage} disabled={offline || query.isFetching} onPress={() => void query.fetchNextPage()} /> : undefined} />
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
    {item.metadata?.confirmed_questions?.map((q, i) => <Text key={`${q.question_id}:${i}`} style={{ color: c.textPrimary }}>{q.subject_name}{q.question_snippet ? ` · ${q.question_snippet}` : ""}{q.points != null ? ` · ${q.points} điểm` : ""}</Text>)}
    {offline && <Feedback tone="info" message="Bạn đang xem thông báo đã tải." />}
    {destination && <AppButton title="Mở tài nguyên liên quan" onPress={() => router.push(destination)} />}
    {!item.read_at && id != null && <AppButton icon="check" title="Đánh dấu đã đọc" disabled={offline || mutation.isPending} loading={mutation.isPending && !mutation.isPaused} onPress={() => mutation.mutate({ notificationId: id })} />}
    <Feedback message={mutation.error ? discoveryError(mutation.error) : null} tone="error" />
  </AppCard> : offline ? <EmptyState title="Thông báo chưa được tải" description="Kết nối mạng để tải thông báo." />
    : query.isPending ? <LoadingState /> : query.error ? <ErrorState message={discoveryError(query.error)} onRetry={() => void query.refetch()} /> : <EmptyState title="Thông báo chưa có trong danh sách đã tải" description="Mở danh sách và tải thêm để tìm thông báo. Backend chưa có API lấy riêng một thông báo." />}
    <AppButton icon="bell" title="Danh sách thông báo" variant="ghost" onPress={() => router.replace("/notifications")} />
  </ScreenContainer>;
}
