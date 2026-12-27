import { useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
import { SafeAreaView } from "react-native-safe-area-context";
import { SocialSheet } from "@/features/social/SocialSheet";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { useRelationList, useRelationOwner } from "./queries";
import { listLabels, type RelationList } from "./model";
import { relationRows, sortPeople, type PeopleOrder } from "./list.model";
import { relationshipError } from "./service";
import { PersonCard } from "./components";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";

const listIcons: Record<RelationList, IconName> = {
  friends: "people", received: "groupAdd", sent: "send", following: "person", followers: "heart", blocked: "lock",
};
const emptyTitles: Record<RelationList, string> = {
  friends: "Chưa có bạn bè", received: "Chưa có lời mời mới", sent: "Chưa gửi lời mời nào",
  following: "Chưa theo dõi ai", followers: "Chưa có người theo dõi", blocked: "Chưa chặn tài khoản nào",
};

export default function RelationshipListsScreen() {
  const top = useBackToTop();
  const params = useLocalSearchParams<{ kind?: string }>();
  const kind: RelationList = params.kind && Object.hasOwn(listLabels, params.kind) ? params.kind as RelationList : "friends";
  const query = useRelationList(kind); const owner = useRelationOwner(); const focused = useIsFocused();
  const { colors: c } = useAppTheme();
  const [menu, setMenu] = useState<string | null>(null);
  const [order, setOrder] = useState<PeopleOrder>("recent");
  const scope = owner ? `${owner}:${kind}` : null;
  useEffect(() => { setMenu(null); }, [owner, kind, focused]);
  const unavailable = [401, 403, 404].includes((query.error as { status?: number } | null)?.status ?? 0);
  const rows = owner && !unavailable ? sortPeople(relationRows(query.data?.pages ?? []), order, row => row.person.full_name) : [];
  const showingMenu = focused && !!scope && menu === scope;
  const currentSession = () => focused && !!owner && owner === questionBankScope();
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <Stack.Screen options={{ title: listLabels[kind] }} />
    <FlatList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32} key={scope ?? "no-session"} data={rows} showsVerticalScrollIndicator={false}
      keyExtractor={(row, index) => row.person.user_id != null ? String(row.person.user_id) : `missing:${index}`}
      contentContainerStyle={{ padding: 20, paddingTop: 16, paddingBottom: 32, gap: 10, flexGrow: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
      refreshControl={<RefreshControl refreshing={!!query.isRefetching && !query.isFetchingNextPage} onRefresh={() => { if (currentSession() && !query.isFetching) void query.refetch(); }} tintColor={c.primaryDark} />}
      ListHeaderComponent={<View style={{ gap: 14, paddingBottom: 10 }}>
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
        {query.blockListIncomplete && !query.error && <ErrorState message="Danh sách chặn chưa đầy đủ. Vui lòng tải lại." onRetry={() => { if (currentSession() && !query.isFetching) void query.refetch(); }} />}
        {query.error && <ErrorState message={relationshipError(query.error)} onRetry={() => { if (currentSession() && !query.isFetching) void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}
      </View>}
      ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title={emptyTitles[kind]} illustration={<View style={{ width: 76, height: 76, borderRadius: 24, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 8 }}><Icon name={listIcons[kind]} size={32} color={c.primaryDark} /></View>} />}
      renderItem={({ item }) => owner ? <PersonCard owner={owner} {...item} /> : null}
      ListFooterComponent={!unavailable && query.hasNextPage ? <AppButton compact icon="plus" title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetching} onPress={() => { if (currentSession() && !query.isFetching) void query.fetchNextPage(); }} /> : undefined}
    />
    {showingMenu && <SocialSheet title="Danh sách quan hệ" compact onClose={() => setMenu(null)}>
      <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
        {(Object.keys(listLabels) as RelationList[]).map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={listLabels[value]} accessibilityState={{ selected: kind === value }}
          onPress={() => { if (!currentSession()) return; setMenu(null); if (kind !== value) router.setParams({ kind: value }); }}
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
