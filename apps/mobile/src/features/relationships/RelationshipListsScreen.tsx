import { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
import { SafeAreaView } from "react-native-safe-area-context";
import { SocialSheet } from "@/features/social/SocialSheet";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useNetworkStore } from "@/store/network.store";
import { isOfflineError } from "@/utils/errors";
import { useAppTheme } from "@/theme/useAppTheme";
import { useRelationList, useRelationOwner } from "./queries";
import { listLabels, type RelationList } from "./model";
import { relationRows, sortPeople, type PeopleOrder } from "./list.model";
import { relationshipError } from "./service";
import { PersonCard } from "./components";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";
import { useTabBarInset } from "@/components/TabBarInset";

const listIcons: Record<RelationList, IconName> = {
  friends: "people", received: "groupAdd", sent: "send", following: "person", followers: "heart", blocked: "lock",
};
const emptyTitles: Record<RelationList, string> = {
  friends: "Chưa có bạn bè", received: "Chưa có lời mời mới", sent: "Chưa gửi lời mời nào",
  following: "Chưa theo dõi ai", followers: "Chưa có người theo dõi", blocked: "Chưa chặn tài khoản nào",
};

export default function RelationshipListsScreen() {
  const tab = useTabBarInset();
  const top = useBackToTop();
  const params = useLocalSearchParams<{ kind?: string }>();
  const paramKind: RelationList | null = params.kind && Object.hasOwn(listLabels, params.kind) ? params.kind as RelationList : null;
  const [selectedKind, setSelectedKind] = useState<RelationList | null>(null);
  useEffect(() => { setSelectedKind(null); }, [paramKind]);
  const kind: RelationList = selectedKind ?? paramKind ?? (tab.inTabs ? "received" : "friends");
  const query = useRelationList(kind);
  const receivedQuery = useRelationList("received", kind !== "received");
  const owner = useRelationOwner(); const focused = useIsFocused(); const online = useNetworkStore(s => s.online);
  const { colors: c } = useAppTheme();
  const [menu, setMenu] = useState<string | null>(null);
  const [order, setOrder] = useState<PeopleOrder>("recent");
  const scope = owner ? `${owner}:${kind}` : null;
  useEffect(() => { setMenu(null); }, [owner, kind, focused]);
  const unavailable = [401, 403, 404].includes((query.error as { status?: number } | null)?.status ?? 0);
  const rows = owner && !unavailable ? sortPeople(relationRows(query.data?.pages ?? []), order, row => row.person.full_name) : [];
  const receivedPages = kind === "received" ? query.data?.pages : receivedQuery.data?.pages;
  const pendingCount = (() => {
    if (!receivedPages?.length) return 0;
    const total = receivedPages.find(page => page.kind === "received" && page.data.total_pending != null);
    if (total && total.kind === "received" && total.data.total_pending != null) return Math.max(0, total.data.total_pending);
    return relationRows(receivedPages).filter(row => row.actions.includes("accept")).length;
  })();
  const showingMenu = focused && !!scope && menu === scope;
  const currentSession = () => focused && !!owner && owner === questionBankScope();
  const switchKind = (next: RelationList) => {
    if (!currentSession() || kind === next) return;
    setSelectedKind(next);
    router.setParams({ kind: next });
  };
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    if (online === false || !currentSession() || query.isFetching) return;
    setRefreshing(true);
    void Promise.resolve(query.refetch()).finally(() => setRefreshing(false));
  };
  return <SafeAreaView edges={tab.edges(tab.inTabs)} style={{ flex: 1, backgroundColor: c.background }}>
    <Stack.Screen options={{ title: listLabels[kind] }} />
    <FlashList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} key={scope ?? "no-session"} data={rows} showsVerticalScrollIndicator={false}
      keyExtractor={(row, index) => row.person.user_id != null ? String(row.person.user_id) : `missing:${index}`}
      contentContainerStyle={{ padding: 20, paddingTop: 16, paddingBottom: 32 + tab.space }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primaryDark} />}
      ListHeaderComponent={<View style={{ gap: 14, paddingBottom: 10 }}>
        {tab.inTabs && <Text accessibilityRole="header" style={{ fontSize: 26, letterSpacing: -0.6, fontWeight: "800", color: c.textPrimary }}>Bạn bè và lời mời</Text>}
        <View accessibilityRole="tablist" style={{ flexDirection: "row", padding: 4, gap: 4, borderRadius: 14, backgroundColor: c.surfaceMuted }}>
          {([["received", "Lời mời kết bạn"], ["friends", "Bạn bè"]] as const).map(([value, label]) => {
            const activeTab = kind === value;
            const badge = value === "received" && pendingCount > 0 ? (pendingCount > 99 ? "99+" : String(pendingCount)) : null;
            return <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: activeTab }} accessibilityLabel={badge ? `${label}, ${badge} lời mời` : label}
              onPress={() => switchKind(value)}
              style={({ pressed }) => ({
                flex: 1, minHeight: 40, paddingHorizontal: 10, borderRadius: 11, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
                backgroundColor: activeTab ? c.surface : "transparent", opacity: pressed && !activeTab ? 0.7 : 1,
                ...(activeTab ? { shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 } : {}),
              })}>
              <Text numberOfLines={1} style={{ color: activeTab ? c.primaryDark : c.textMuted, fontSize: 14, fontWeight: activeTab ? "700" : "600" }}>{label}</Text>
              {badge && <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: c.danger, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{badge}</Text>
              </View>}
            </Pressable>;
          })}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Tìm kiếm người dùng" onPress={() => { if (currentSession()) router.push("/social/people"); }}
            style={({ pressed }) => ({ flex: 1, minHeight: 50, paddingHorizontal: 15, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, borderWidth: 0.5, borderColor: c.border, backgroundColor: pressed ? c.surfaceMuted : c.surface })}>
            <Icon name="search" size={20} color={c.textMuted} /><Text style={{ color: c.textMuted, fontSize: 14, flexShrink: 1 }}>Tìm người dùng</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Chọn danh sách quan hệ. ${listLabels[kind]}`} accessibilityState={{ expanded: showingMenu }}
            onPress={() => { if (currentSession()) setMenu(scope); }}
            style={({ pressed }) => ({ minWidth: 58, minHeight: 50, paddingHorizontal: 12, borderRadius: 12, backgroundColor: pressed ? c.surfaceMuted : c.primarySoft, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 })}>
            <Icon name={listIcons[kind]} size={21} color={c.primaryDark} /><Icon name="chevronDown" size={13} color={c.primaryDark} />
          </Pressable>
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel="Sắp xếp danh sách" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <Text style={{ color: c.textMuted, fontSize: 13 }}>Sắp xếp:</Text>
          {([["recent", "Mới nhất"], ["name", "Tên A–Z"]] as const).map(([value, label]) => <AppButton key={value} compact title={label} selected={order === value}
            variant={order === value ? "primary" : "secondary"} onPress={() => setOrder(value)} />)}
        </View>
        {query.blockListIncomplete && !query.error && online !== false && <ErrorState message="Danh sách chặn chưa đầy đủ. Vui lòng tải lại." onRetry={() => { if (currentSession() && !query.isFetching) void query.refetch(); }} />}
        {query.error && online !== false && !isOfflineError(query.error) && <ErrorState message={relationshipError(query.error)} onRetry={() => { if (currentSession() && !query.isFetching) void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}
      </View>}
      ListEmptyComponent={query.isPending ? <LoadingState rows={6} message="Đang tải danh sách…" /> : query.error ? undefined : <EmptyState title={emptyTitles[kind]} illustration={<View style={{ width: 76, height: 76, borderRadius: 24, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 8 }}><Icon name={listIcons[kind]} size={32} color={c.primaryDark} /></View>} />}
      renderItem={({ item }) => owner ? <View style={{ marginBottom: 10 }}><PersonCard owner={owner} {...item} /></View> : null}
      ListFooterComponent={!unavailable && query.hasNextPage ? <AppButton compact icon="plus" title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetching} onPress={() => { if (currentSession() && !query.isFetching) void query.fetchNextPage(); }} /> : undefined}
    />
    {showingMenu && <SocialSheet title="Danh sách quan hệ" compact onClose={() => setMenu(null)}>
      <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
        {(Object.keys(listLabels) as RelationList[]).map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={listLabels[value]} accessibilityState={{ selected: kind === value }}
          onPress={() => { if (!currentSession()) return; setMenu(null); switchKind(value); }}
          style={({ pressed }) => ({ minHeight: 54, padding: 14, marginBottom: 3, gap: 14, flexDirection: "row", alignItems: "center", borderRadius: 10, backgroundColor: kind === value ? c.primarySoft : pressed ? c.surfaceMuted : "transparent" })}>
          <Icon name={listIcons[value]} size={21} color={kind === value ? c.primaryDark : c.textMuted} />
          <Text style={{ flex: 1, color: kind === value ? c.primaryDark : c.textPrimary, fontSize: 15, fontWeight: kind === value ? "600" : "400" }}>{listLabels[value]}</Text>
          {kind === value && <Icon name="check" size={18} color={c.primaryDark} />}
        </Pressable>)}
      </ScrollView>
    </SocialSheet>}
    <BackToTopButton visible={top.show} onPress={top.scrollTop} />
  </SafeAreaView>;
}
