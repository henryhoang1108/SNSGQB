import { hashKey } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { acceptProfile, profileKey } from "@/features/profile/hooks";
import { getMyProfile } from "@/features/profile/service";
import { assertRelationOwner } from "@/features/relationships/service";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { expired, type DisplayItem } from "./model";
import { cosmeticsKey, defaultInventory, defaultShop, inventoryOptions, shopOptions } from "./queries";
import { buyCosmetic, equipCosmetic, getInventory, getShop, unequipCosmetic } from "./service";

type Action = "buy" | "equip" | "unequip" | "reconcile";
export type CosmeticAction = { owner: string; action: Action; item: DisplayItem; slotId?: number };
type Result = { status: "bought" | "owned" | "equipped" | "unequipped" | "unowned" | "uncertain"; synced: boolean };
const running = new Set<string>();
// Keep uncertain purchases across screens and re-login as the same account within this process.
const uncertain = new Map<string, number>();
const purchaseKey = (owner: string, item: DisplayItem) => `${owner.split(":").at(-1)}:${item.cosmetic_id}`;

export function needsPurchaseCheck(owner: string, item: DisplayItem) {
  return uncertain.has(purchaseKey(owner, item));
}

export async function refresh(owner: string, profile: boolean) {
  assertRelationOwner(owner);
  const version = getAuthSessionVersion();
  const userId = useAuthStore.getState().user?.userId;
  await queryClient.cancelQueries({ queryKey: cosmeticsKey(owner) });
  assertRelationOwner(owner);
  await queryClient.invalidateQueries({ queryKey: cosmeticsKey(owner), refetchType: "none" });
  const shop = shopOptions(owner);
  const inventory = inventoryOptions(owner);
  const canonical = new Set([hashKey(shop.queryKey), hashKey(inventory.queryKey)]);
  const refreshReads = queryClient.refetchQueries({
    queryKey: cosmeticsKey(owner), type: "active",
    predicate: query => !canonical.has(query.queryHash),
  }, { throwOnError: true });
  const results = await Promise.allSettled([
    refreshReads,
    queryClient.fetchInfiniteQuery(shop),
    queryClient.fetchInfiniteQuery(inventory),
    ...(profile ? [queryClient.cancelQueries({ queryKey: profileKey(version, userId), exact: true })
      .then(() => { assertRelationOwner(owner); return getMyProfile(); })
      .then(data => acceptProfile(data, version))] : []),
  ]);
  assertRelationOwner(owner);
  return results.every(result => result.status === "fulfilled");
}

async function findShopItem(owner: string, item: DisplayItem) {
  const used = new Set<number>();
  let after: number | undefined;
  let page = await getShop(owner, { ...defaultShop, type: item.type });
  while (true) {
    const current = page.items.find(row => row.cosmetic_id === item.cosmetic_id);
    if (current || !page.pagination?.has_next) return { current, balance: page.user_points };
    after = page.pagination.after ?? undefined;
    if (after == null || used.has(after)) throw new ApiError("INVALID_RESPONSE", "Không xác định được trang vật phẩm tiếp theo.", 200);
    used.add(after);
    page = await getShop(owner, { ...defaultShop, type: item.type }, after);
  }
}

async function findInventoryItem(owner: string, item: DisplayItem) {
  const filters = { ...defaultInventory, type: item.type };
  const first = await getInventory(owner, filters);
  const slot = first.currently_equipped[item.type];
  const used = new Set<number>();
  let page = first;
  while (true) {
    const owned = page.inventory.find(row => row.cosmetic_id === item.cosmetic_id);
    if (owned || !page.pagination?.has_next) return { owned, slot };
    const after = page.pagination.after;
    if (after == null || used.has(after)) throw new ApiError("INVALID_RESPONSE", "Không xác định được trang túi đồ tiếp theo.", 200);
    used.add(after);
    page = await getInventory(owner, filters, after);
  }
}

async function reconcile(owner: string, item: DisplayItem): Promise<Result> {
  const key = purchaseKey(owner, item);
  const results = await Promise.allSettled([findShopItem(owner, item), findInventoryItem(owner, item), refresh(owner, false)]);
  assertRelationOwner(owner);
  const [shop, inventory, update] = results;
  const synced = update.status === "fulfilled" && update.value;
  if (shop.status === "fulfilled" && inventory.status === "fulfilled") {
    if (inventory.value.owned || shop.value.current?.owned) {
      uncertain.delete(key);
      return { status: "owned", synced };
    }
    if (shop.value.current && shop.value.balance === uncertain.get(key)) {
      uncertain.delete(key);
      return { status: "unowned", synced };
    }
  }
  return { status: "uncertain", synced };
}

async function purchase(owner: string, item: DisplayItem): Promise<Result> {
  const { current, balance } = await findShopItem(owner, item);
  if (!current) throw new ApiError("RESOURCE_NOT_FOUND", "Không tìm thấy vật phẩm đang mở bán.", 404);
  if (current.owned) {
    await refresh(owner, false);
    throw new ApiError("ACTION_ALREADY_PERFORMED", "Vật phẩm đã được sở hữu.", 409);
  }
  if (expired(current)) throw new ApiError("COSMETIC_EXPIRED", "Vật phẩm đã hết hạn mở bán.", 410);
  if (current.price !== item.price) {
    await refresh(owner, false);
    throw new ApiError("PRICE_CHANGED", "Giá vật phẩm đã đổi.", 0);
  }
  if (balance < current.price) {
    await refresh(owner, false);
    throw new ApiError("ACTION_NOT_ALLOWED", "Không đủ Xu.", 403);
  }
  try {
    await buyCosmetic(owner, item.cosmetic_id);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500 || error.status < 400) {
      uncertain.set(purchaseKey(owner, item), balance);
      assertRelationOwner(owner);
      return reconcile(owner, item);
    }
    await refresh(owner, false);
    throw error;
  }
  return { status: "bought", synced: await refresh(owner, false) };
}

export async function performCosmeticAction({ owner, item, action, slotId }: CosmeticAction): Promise<Result> {
  assertRelationOwner(owner);
  const account = String(useAuthStore.getState().user?.userId);
  if (running.has(account)) throw new ApiError("BUSY", "Một thao tác khác đang xử lý.", 0);
  running.add(account);
  try {
    if (action === "reconcile" || (action === "buy" && needsPurchaseCheck(owner, item))) return await reconcile(owner, item);
    if (action === "buy") return await purchase(owner, item);
    const { owned, slot } = await findInventoryItem(owner, item);
    const equipped = slot?.cosmetic_id === item.cosmetic_id;
    if (action === "equip") {
      if (!owned) throw new ApiError("COSMETIC_NOT_OWNED", "Chưa sở hữu vật phẩm.", 403);
      if (expired(owned)) throw new ApiError("COSMETIC_EXPIRED", "Vật phẩm đã hết hạn.", 410);
      if (slot?.cosmetic_id !== slotId || equipped) {
        await refresh(owner, false);
        throw new ApiError("SLOT_CHANGED", "Vị trí trang bị đã thay đổi.", 0);
      }
      try { await equipCosmetic(owner, item.cosmetic_id); }
      catch (error) { await refresh(owner, true); throw error; }
      return { status: "equipped", synced: await refresh(owner, true) };
    }
    if (!equipped) {
      await refresh(owner, false);
      throw new ApiError("ACTION_NOT_ALLOWED", "Vật phẩm không được trang bị.", 403);
    }
    try { await unequipCosmetic(owner, item.cosmetic_id); }
    catch (error) { await refresh(owner, true); throw error; }
    return { status: "unequipped", synced: await refresh(owner, true) };
  } finally {
    running.delete(account);
  }
}
