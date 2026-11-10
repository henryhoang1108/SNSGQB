import { relationRows } from "./list.model";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { useRelationList, useRelationOwner } from "./queries";
import { listLabels, type RelationList } from "./model";
import { relationshipError } from "./service";
import { PersonCard } from "./components";
export default function RelationshipListsScreen() {
  const params = useLocalSearchParams<{ kind?: string }>(); const kind: RelationList = params.kind && Object.hasOwn(listLabels, params.kind) ? params.kind as RelationList : "friends";
  const query = useRelationList(kind); const owner = useRelationOwner(); const { colors: c } = useAppTheme();
  if (DEMO_MODE) return <ScreenContainer><Feedback tone="info" message="Quan hệ người dùng chỉ có trong Live Mode, không có dữ liệu mẫu." /></ScreenContainer>;
  const rows = relationRows(query.data?.pages ?? []);
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
    <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ position: "absolute", top: -100, right: -100, width: 360, height: 260, borderRadius: 160, backgroundColor: c.primarySoft, opacity: 0.5, transform: [{ rotate: "25deg" }] }} />
    <FlatList data={rows}
    keyExtractor={(row, i) => `${row.person.user_id ?? "missing"}:${i}`} contentContainerStyle={{ padding: 20, gap: 14, flexGrow: 1 }}
    refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}
    ListHeaderComponent={<View style={{ gap: 12 }}><Text style={{ color: c.textPrimary, fontSize: 22, fontWeight: "600" }}>{listLabels[kind]}</Text>
      <AppButton title="Tìm kiếm người dùng" onPress={() => router.push("/social/people")} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{(Object.keys(listLabels) as RelationList[]).map(value => <AppButton compact selected={kind === value} icon={kind === value ? "check" : "people"} key={value} title={listLabels[value]} variant={kind === value ? "primary" : "secondary"} onPress={() => router.setParams({ kind: value })} />)}</View>
      {query.error && <ErrorState message={relationshipError(query.error)} onRetry={() => { void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()); }} />}
    </View>}
    ListEmptyComponent={query.isPending ? <LoadingState /> : query.error ? undefined : <EmptyState title="Danh sách hiện đang trống" />}
    renderItem={({ item }) => owner ? <PersonCard owner={owner} {...item} /> : null}
    ListFooterComponent={query.hasNextPage ? <AppButton icon="plus" title="Tải thêm" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : undefined} />
  </SafeAreaView>;
}
