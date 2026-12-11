import { useEffect, useRef, useState } from "react";
import { AppState, FlatList, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useRelationOwner } from "@/features/relationships/queries";
import { useAppTheme } from "@/theme/useAppTheme";
import { SafeAreaView } from "react-native-safe-area-context";
import { CosmeticDetails, CosmeticRow } from "./components";
import {
  coinFormat, cosmeticType, expired, rarity, rarityLabels, typeLabels, type CosmeticType, type DisplayItem, type Rarity, type Sort,
} from "./model";
import { defaultInventory, defaultShop, useInventory, useShop } from "./queries";
import { cosmeticIssue } from "./service";

const sortLabels: Record<Sort, string> = { NEWEST: "Mới nhất", PRICE_ASC: "Giá thấp đến cao", PRICE_DESC: "Giá cao đến thấp", RARITY: "Độ hiếm" };

export default function CosmeticsScreen({ shopping }: { shopping: boolean }) {
  const owner = useRelationOwner();
  return owner ? <Catalog key={owner} owner={owner} shopping={shopping} /> : null;
}

function FilterOptions<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void;
}) {
  const { colors, typography, spacing } = useAppTheme();
  return <View style={{ gap: spacing.xs }}>
    <Text style={{ ...typography.caption, color: colors.textMuted }}>{label}</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
      {options.map(([key, title]) => <AppButton key={key} title={title} compact selected={value === key}
        style={{ minHeight: 44 }} variant="secondary" onPress={() => onChange(key)} />)}
    </View>
  </View>;
}

function Catalog({ owner, shopping }: { owner: string; shopping: boolean }) {
  const { colors, typography, spacing } = useAppTheme();
  const focused = useIsFocused();
  const [type, setType] = useState<CosmeticType | "all">("all");
  const [rarityFilter, setRarity] = useState<Rarity | "all">("all");
  const [onlyUnlocked, setOnlyUnlocked] = useState<"owned" | "all">("owned");
  const [sort, setSort] = useState<Sort>("NEWEST");
  const [filterOpen, setFilterOpen] = useState(false);
  const [selected, setSelected] = useState<DisplayItem>();
  const filteredType = type === "all" ? undefined : type;
  const shop = useShop(owner, { ...defaultShop, sort_by: sort, type: filteredType }, shopping);
  const inventory = useInventory(owner, shopping ? defaultInventory : { ...defaultInventory, type: filteredType,
    rarity: rarityFilter === "all" ? undefined : rarityFilter, only_unlocked: onlyUnlocked === "owned" });
  const query = shopping ? shop : inventory;
  const shopData = shop.data?.pages[0];
  const inventoryData = inventory.data?.pages[0];
  const equipped = inventory.isSuccess && !inventory.isFetching ? inventoryData?.currently_equipped : undefined;
  const summary = inventoryData?.summary;
  const balance = shop.isSuccess ? shopData?.user_points : undefined;
  const rows = shopping ? shop.data?.pages.flatMap(page => page.items) ?? [] : inventory.data?.pages.flatMap(page => page.inventory) ?? [];
  const items = [...new Map(rows.map(item => [item.cosmetic_id, item])).values()];

  const refresh = useRef(() => {});
  refresh.current = () => {
    if (shopping) void shop.refetch();
    void inventory.refetch();
  };
  const wasFocused = useRef(focused);
  useEffect(() => {
    if (focused && !wasFocused.current) refresh.current();
    wasFocused.current = focused;
    if (!focused) return;
    const subscription = AppState.addEventListener("change", state => { if (state === "active") refresh.current(); });
    return () => subscription.remove();
  }, [focused]);

  const isOwned = (item: DisplayItem) => shopping ? item.owned === true : onlyUnlocked === "owned" || item.unlocked_at != null;
  const current = selected && (items.find(row => row.cosmetic_id === selected.cosmetic_id) ?? selected);
  const listFailure = query.isError && !query.isFetchNextPageError;
  const summaryText = summary?.collection_completion_percent == null ? null : `${coinFormat.format(summary.collection_completion_percent)}% bộ sưu tập`;
  const ownedCounts = rarity.options.flatMap(key => summary?.by_rarity?.[key] != null ? [`${rarityLabels[key]} ${summary.by_rarity[key]}`] : []);
  const header = <View style={{ gap: spacing.md }}>
    {shopping ? <AppCard style={{ gap: spacing.xs }}>
      <Text style={{ ...typography.caption, color: colors.textMuted }}>Số dư SQB Coins</Text>
      <Text accessibilityRole="header" style={{ ...typography.heading, color: colors.accent }}>{balance == null ? shop.isPending ? "Đang tải số dư…" : "Chưa tải được số dư" : `${coinFormat.format(balance)} Xu`}</Text>
      <AppButton title="Túi đồ" variant="secondary" onPress={() => router.push("/cosmetics/inventory")} />
    </AppCard> : <AppCard>
      <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>Đang trang bị</Text>
      {equipped ? cosmeticType.options.map(slot => {
        const entry = equipped[slot];
        const item = entry && (items.find(row => row.cosmetic_id === entry.cosmetic_id) ?? { ...entry, type: slot });
        return item ? <CosmeticRow key={slot} item={item} status="Đang trang bị" onPress={() => setSelected(item)} />
          : <Text key={slot} style={{ ...typography.body, color: colors.textMuted }}>{typeLabels[slot]} · Chưa trang bị</Text>;
      }) : !query.isError && <Text style={{ ...typography.body, color: colors.textMuted }}>Đang tải vị trí trang bị…</Text>}
      {summary && <Text style={{ ...typography.body, color: colors.textPrimary }}>{summary.total_unlocked} vật phẩm đã mở khóa{summaryText ? ` · ${summaryText}` : ""}</Text>}
      {ownedCounts.length > 0 && <Text style={{ ...typography.caption, color: colors.textMuted }}>{ownedCounts.join(" · ")}</Text>}
    </AppCard>}
    <AppButton title={filterOpen ? "Ẩn bộ lọc" : "Bộ lọc"} icon={filterOpen ? "chevronDown" : "chevron"} variant="secondary" onPress={() => setFilterOpen(value => !value)} />
    {filterOpen && <AppCard>
      <FilterOptions label="Loại vật phẩm" value={type} options={[["all", "Tất cả"], ...cosmeticType.options.map(key => [key, typeLabels[key]] as const)]} onChange={setType} />
      {shopping ? <FilterOptions label="Sắp xếp" value={sort} options={Object.entries(sortLabels) as [Sort, string][]} onChange={setSort} /> : <>
        <FilterOptions label="Độ hiếm" value={rarityFilter} options={[["all", "Tất cả"], ...rarity.options.map(key => [key, rarityLabels[key]] as const)]} onChange={setRarity} />
        <FilterOptions label="Sở hữu" value={onlyUnlocked} options={[["owned", "Đã mở khóa"], ["all", "Tất cả"]]} onChange={setOnlyUnlocked} />
      </>}
    </AppCard>}
    {!shopping && <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>{onlyUnlocked === "owned" ? "Vật phẩm sở hữu" : "Vật phẩm"}</Text>}
  </View>;
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
    <FlatList
      style={{ flex: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl, rowGap: spacing.sm }}
      data={listFailure ? [] : items}
      keyExtractor={item => String(item.cosmetic_id)}
      refreshing={query.isRefetching && !query.isFetchNextPageError}
      onRefresh={() => refresh.current()}
      ListHeaderComponent={header}
      renderItem={({ item }) => {
        const status = [
          isOwned(item) ? "Đã sở hữu" : shopping ? expired(item) ? null : "Đang mở bán" : "Chưa mở khóa",
          equipped?.[item.type]?.cosmetic_id === item.cosmetic_id ? "Đang trang bị" : null,
          expired(item) ? shopping ? "Hết hạn mở bán" : "Hết hạn sở hữu" : null,
        ].filter(Boolean).join(" · ");
        return <AppCard style={{ paddingVertical: 3 }}><CosmeticRow item={item} status={status} onPress={() => setSelected(item)} /></AppCard>;
      }}
      ListEmptyComponent={query.isPending ? <LoadingState message={shopping ? "Đang tải cửa hàng…" : "Đang tải túi đồ…"} />
        : listFailure ? <ErrorState message={cosmeticIssue(query.error)} onRetry={() => refresh.current()} />
          : <><EmptyState title={shopping ? "Không có vật phẩm đang mở bán" : "Không có vật phẩm phù hợp"} />
            {!shopping && <AppButton title="Đến cửa hàng" onPress={() => router.push("/cosmetics/shop")} />}</>}
      ListFooterComponent={query.hasNextPage ? <AppButton title={query.isFetchNextPageError ? "Thử tải thêm" : "Tải thêm"} variant="secondary"
        loading={query.isFetchingNextPage} disabled={query.isFetching} onPress={() => { if (!query.isFetching) void query.fetchNextPage({ cancelRefetch: false }); }} /> : undefined}
    />
    {current && focused && <CosmeticDetails key={current.cosmetic_id} owner={owner} item={current} shopping={shopping}
      owned={isOwned(current)} balance={balance} equipped={equipped} canChange={query.isSuccess && !query.isFetching}
      onClose={() => setSelected(undefined)} onRefresh={() => refresh.current()} />}
  </SafeAreaView>;
}
