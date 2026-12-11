import { infiniteQueryOptions, useInfiniteQuery } from "@tanstack/react-query";
import { retryCatalog } from "@/features/questionbank/queries";
import { nextCosmeticPage, type InventoryFilters, type ShopFilters } from "./model";
import { getInventory, getShop } from "./service";

export const cosmeticsKey = (owner: string) => ["cosmetics", owner] as const;
export const defaultShop = { sort_by: "NEWEST", limit: 20 } as const;
export const defaultInventory = { only_unlocked: true, limit: 20 } as const;
const options = { initialPageParam: undefined as number | undefined, retry: retryCatalog, networkMode: "always", refetchOnMount: "always" } as const;

export function shopOptions(owner: string, filters: ShopFilters = defaultShop) {
  return infiniteQueryOptions({
    ...options, queryKey: [...cosmeticsKey(owner), "shop", filters],
    queryFn: ({ pageParam, signal }) => getShop(owner, filters, pageParam, signal),
    getNextPageParam: (last, _pages, _cursor, used) => nextCosmeticPage(last, used),
  });
}

export function inventoryOptions(owner: string, filters: InventoryFilters = defaultInventory) {
  return infiniteQueryOptions({
    ...options, queryKey: [...cosmeticsKey(owner), "inventory", filters],
    queryFn: ({ pageParam, signal }) => getInventory(owner, filters, pageParam, signal),
    getNextPageParam: (last, _pages, _cursor, used) => nextCosmeticPage(last, used),
  });
}

export function useShop(owner: string, filters: ShopFilters, enabled = true) {
  return useInfiniteQuery({ ...shopOptions(owner, filters), enabled });
}

export function useInventory(owner: string, filters: InventoryFilters = defaultInventory) {
  return useInfiniteQuery(inventoryOptions(owner, filters));
}
