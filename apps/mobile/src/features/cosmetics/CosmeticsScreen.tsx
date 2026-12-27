import { useEffect, useRef, useState } from "react";
import { AppState, FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { AppButton, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { Chip } from "@/components/Chip";
import { Icon } from "@/components/design";
import { useRelationOwner } from "@/features/relationships/queries";
import { useAppTheme } from "@/theme/useAppTheme";
import { SafeAreaView } from "react-native-safe-area-context";
import { CosmeticDetails, CosmeticImage, CosmeticRow } from "./components";
import { BackToTopButton, useBackToTop } from "@/components/BackToTop";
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

/** One horizontal row of chips: always visible, one tap to filter (no "Bộ lọc" box to open first). */
function FilterOptions<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void;
}) {
  return <ScrollView horizontal accessibilityLabel={label} showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
    {options.map(([key, title]) => <Chip key={key} title={title} selected={value === key} onPress={() => onChange(key)} />)}
  </ScrollView>;
}

function Catalog({ owner, shopping }: { owner: string; shopping: boolean }) {
  const { colors, typography, spacing } = useAppTheme();
  const focused = useIsFocused();
  const [type, setType] = useState<CosmeticType | "all">("all");
  const [rarityFilter, setRarity] = useState<Rarity | "all">("all");
  const [onlyUnlocked, setOnlyUnlocked] = useState<"owned" | "all">("owned");
  const [sort, setSort] = useState<Sort>("NEWEST");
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
  const bagEmpty = onlyUnlocked === "owned" && type === "all" && rarityFilter === "all";
  const typeOptions = [["all", "Tất cả"], ...cosmeticType.options.map(key => [key, typeLabels[key]] as const)] as const;
  const header = <View style={{ gap: 14, paddingBottom: 6 }}>
    {shopping ? <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft ?? colors.surfaceMuted }}>
        <Icon name="bag" size={20} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.textMuted, fontSize: 13 }}>Số dư của bạn</Text>
        <Text accessibilityRole="header" style={{ color: colors.textPrimary, fontSize: 22, fontWeight: "800" }}>{balance == null ? shop.isPending ? "Đang tải…" : "—" : `${coinFormat.format(balance)} Xu`}</Text>
      </View>
      <AppButton compact icon="grid" title="Túi đồ" variant="secondary" onPress={() => router.push("/cosmetics/inventory")} />
    </View> : <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={{ color: colors.textMuted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>Đang trang bị</Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {cosmeticType.options.map(slot => {
          const entry = equipped?.[slot];
          const item = entry && (items.find(row => row.cosmetic_id === entry.cosmetic_id) ?? { ...entry, type: slot });
          return <Pressable key={slot} accessibilityRole="button" accessibilityLabel={`${typeLabels[slot]}: ${item ? item.name : "chưa trang bị"}`} disabled={!item}
            onPress={() => item && setSelected(item)} style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12,
              borderWidth: 1, borderColor: colors.divider, opacity: pressed ? 0.7 : 1 })}>
            {item ? <CosmeticImage url={item.asset_url} size={40} /> : <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderStyle: "dashed", borderColor: colors.border }}>
              <Icon name="plus" size={16} color={colors.textMuted} /></View>}
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 12 }}>{typeLabels[slot]}</Text>
              <Text numberOfLines={1} style={{ color: item ? colors.textPrimary : colors.textMuted, fontSize: 14, fontWeight: "600" }}>{item ? item.name : equipped ? "Trống" : "…"}</Text>
            </View>
          </Pressable>;
        })}
      </View>
      {summary && <Text style={{ color: colors.textMuted, fontSize: 13 }}>{summary.total_unlocked} vật phẩm đã mở khóa{summaryText ? ` · ${summaryText}` : ""}{ownedCounts.length > 0 && summary.total_unlocked > 0 ? ` · ${ownedCounts.join(", ")}` : ""}</Text>}
    </View>}
    <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.divider }}>
      <FilterOptions label="Loại vật phẩm" value={type} options={typeOptions} onChange={setType} />
      {shopping ? <FilterOptions label="Sắp xếp" value={sort} options={Object.entries(sortLabels) as [Sort, string][]} onChange={setSort} /> : <>
        <FilterOptions label="Sở hữu" value={onlyUnlocked} options={[["owned", "Đã mở khóa"], ["all", "Tất cả vật phẩm"]]} onChange={setOnlyUnlocked} />
        <FilterOptions label="Độ hiếm" value={rarityFilter} options={[["all", "Mọi độ hiếm"], ...rarity.options.map(key => [key, rarityLabels[key]] as const)]} onChange={setRarity} />
      </>}
    </View>
  </View>;
  const top = useBackToTop();
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
    <FlatList ref={top.ref as never} onScroll={top.onScroll} scrollEventThrottle={32}
      style={{ flex: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
      contentContainerStyle={{ padding: 16, paddingBottom: spacing.xxl }}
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
        return <View style={{ borderBottomWidth: 1, borderBottomColor: colors.divider }}><CosmeticRow item={item} status={status} onPress={() => setSelected(item)} /></View>;
      }}
      ListEmptyComponent={query.isPending ? <LoadingState message={shopping ? "Đang tải cửa hàng…" : "Đang tải túi đồ…"} />
        : listFailure ? <ErrorState message={cosmeticIssue(query.error)} onRetry={() => refresh.current()} />
          : <><EmptyState title={shopping ? "Không có vật phẩm đang mở bán" : bagEmpty ? "Túi đồ còn trống" : "Không có vật phẩm phù hợp"}
              description={shopping ? "Thử chọn loại vật phẩm khác." : bagEmpty ? "Mua khung avatar hoặc bong bóng chat ở cửa hàng để trang trí hồ sơ." : "Thử bỏ bớt bộ lọc."} />
            {!shopping && <View style={{ alignItems: "center" }}><AppButton compact icon="bag" title="Đến cửa hàng" onPress={() => router.push("/cosmetics/shop")} /></View>}</>}
      ListFooterComponent={query.hasNextPage ? <AppButton title={query.isFetchNextPageError ? "Thử tải thêm" : "Tải thêm"} variant="secondary"
        loading={query.isFetchingNextPage} disabled={query.isFetching} onPress={() => { if (!query.isFetching) void query.fetchNextPage({ cancelRefetch: false }); }} /> : undefined}
    />
    {current && focused && <CosmeticDetails key={current.cosmetic_id} owner={owner} item={current} shopping={shopping}
      owned={isOwned(current)} balance={balance} equipped={equipped} canChange={query.isSuccess && !query.isFetching}
      onClose={() => setSelected(undefined)} onRefresh={() => refresh.current()} />}
    <BackToTopButton visible={top.show} onPress={top.scrollTop} />
  </SafeAreaView>;
}
