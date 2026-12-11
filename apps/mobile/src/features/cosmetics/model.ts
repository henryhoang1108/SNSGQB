import { z } from "zod";

export const cosmeticId = z.number().int().positive().safe();
export const cosmeticType = z.enum(["AVATAR_FRAME", "CHAT_BUBBLE"]);
export const rarity = z.enum(["COMMON", "RARE", "EPIC", "LEGENDARY"]);
export type CosmeticType = z.infer<typeof cosmeticType>;
export type Rarity = z.infer<typeof rarity>;
export type Sort = "NEWEST" | "PRICE_ASC" | "PRICE_DESC" | "RARITY";
export type ShopFilters = { type?: CosmeticType; sort_by?: Sort; limit?: number };
export type InventoryFilters = { type?: CosmeticType; rarity?: Rarity; only_unlocked?: boolean; limit?: number };

const text = z.string().nullish();
const date = z.string().datetime({ offset: true }).nullish();
const points = z.number().finite().nonnegative();
const pagination = z.object({
  before: cosmeticId.nullish(), after: cosmeticId.nullish(),
  has_prev: z.boolean().nullish(), has_next: z.boolean().nullish(),
}).superRefine((value, context) => {
  if (value.has_next && value.after == null) context.addIssue({ code: "custom", path: ["after"], message: "Thiếu con trỏ trang tiếp theo" });
}).nullish();
const reference = z.object({ cosmetic_id: cosmeticId, name: z.string().trim().min(1), asset_url: text });
const item = reference.extend({ description: text, type: cosmeticType, rarity, available_until: date });
export const shopItem = item.extend({ price: points, original_price: points.nullish(), owned: z.boolean() });
export const inventoryItem = item.extend({
  unlocked_at: date,
  acquire_method: z.enum(["ACHIEVEMENT", "SHOP_PURCHASE", "EVENT", "SYSTEM_GIFT"]).nullish(),
});
export const shopPage = z.object({ user_points: points, items: z.array(shopItem), pagination });
export const inventoryPage = z.object({
  summary: z.object({
    total_unlocked: z.number().int().nonnegative(),
    by_rarity: z.record(z.number().int().nonnegative()).nullish(),
    collection_completion_percent: points.max(100).nullish(),
  }).nullish(),
  currently_equipped: z.object({ AVATAR_FRAME: reference.nullish(), CHAT_BUBBLE: reference.nullish() }),
  inventory: z.array(inventoryItem),
  pagination,
});

const itemReference = reference.pick({ cosmetic_id: true, name: true });
const itemMap = z.union([itemReference, z.record(z.object({}).passthrough())]);
const profileUpdate = z.record(z.string().nullable()).nullish();
export const equipReceipt = reference.extend({
  type: cosmeticType, equipped_at: date, previous_item: itemMap.nullish(), profile_updated: profileUpdate,
});
export const unequipReceipt = z.object({ slot: cosmeticType, unequipped_item: itemMap, profile_updated: profileUpdate });
export type ShopItem = z.infer<typeof shopItem>;
export type InventoryItem = z.infer<typeof inventoryItem>;
export type Equipped = z.infer<typeof inventoryPage>["currently_equipped"];
export type Item = ShopItem | InventoryItem;
export type DisplayItem = Pick<Item, "cosmetic_id" | "name" | "type" | "asset_url"> & Partial<InventoryItem & ShopItem>;

export const typeLabels: Record<CosmeticType, string> = { AVATAR_FRAME: "Khung avatar", CHAT_BUBBLE: "Bong bóng chat" };
export const rarityLabels: Record<Rarity, string> = { COMMON: "Phổ thông", RARE: "Hiếm", EPIC: "Sử thi", LEGENDARY: "Huyền thoại" };
export const acquisitionLabels = { ACHIEVEMENT: "Thành tích", SHOP_PURCHASE: "Mua tại cửa hàng", EVENT: "Sự kiện", SYSTEM_GIFT: "Quà hệ thống" } as const;
export const coinFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 8 });
export function expired(item: { available_until?: string | null }, now = Date.now()) {
  return item.available_until != null && Date.parse(item.available_until) <= now;
}

export function nextCosmeticPage(page: { pagination?: z.infer<typeof pagination> }, used: (number | undefined)[]) {
  const next = page.pagination?.has_next ? page.pagination.after ?? undefined : undefined;
  return used.includes(next) ? undefined : next;
}
