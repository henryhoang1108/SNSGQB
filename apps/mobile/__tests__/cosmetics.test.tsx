jest.mock("../src/components/BackToTop", () => ({ useBackToTop: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), useScrollTopState: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), BackToTopButton: "BackToTopButton" }));
import { act, type ReactElement } from "react";
import { createRoot } from "test-renderer";
import { QueryClientProvider, type InfiniteData } from "@tanstack/react-query";
import { router } from "expo-router";
import { api, ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { acceptProfile } from "@/features/profile/hooks";
import { getMyProfile } from "@/features/profile/service";
import { needsPurchaseCheck, performCosmeticAction } from "@/features/cosmetics/actions";
import { CosmeticDetails, CosmeticImage } from "@/features/cosmetics/components";
import CosmeticsScreen from "@/features/cosmetics/CosmeticsScreen";
import { getInventory, getShop, cosmeticIssue } from "@/features/cosmetics/service";
import { inventoryOptions, shopOptions } from "@/features/cosmetics/queries";
import type { InventoryItem } from "@/features/cosmetics/model";

jest.mock("react-native", () => ({
  AppState: { addEventListener: () => ({ remove: () => {} }) },
  FlatList: (props: { data: unknown[]; ListHeaderComponent: ReactElement; ListEmptyComponent: ReactElement; ListFooterComponent?: ReactElement }) =>
    jest.requireActual("react").createElement("FlatList", props, props.ListHeaderComponent, props.data.length === 0 && props.ListEmptyComponent, props.ListFooterComponent),
  Image: "Image", Pressable: "Pressable", ScrollView: "ScrollView", Text: "Text", View: "View",
}));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useIsFocused: () => true }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", EmptyState: "EmptyState", ErrorState: "ErrorState",
  Feedback: "Feedback", LoadingState: "LoadingState" }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/components/Chip", () => ({ Chip: "Chip" }));
jest.mock("@/features/social/SocialSheet", () => ({ SocialSheet: "SocialSheet" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {}, spacing: {} }) }));
jest.mock("@/features/questionbank/queries", () => ({ retryCatalog: () => false }));
jest.mock("@/features/relationships/queries", () => ({ useRelationOwner: () => mockOwner }));
jest.mock("@/features/relationships/service", () => ({ assertRelationOwner: (owner: string) => {
  if (owner !== mockOwner) throw new Error("Session changed");
} }));
jest.mock("@/features/profile/hooks", () => ({
  acceptProfile: jest.fn(), profileKey: (version: number, id: number) => ["profile", version, id],
}));
jest.mock("@/features/profile/service", () => ({ getMyProfile: jest.fn() }));
jest.mock("@/store/auth.store", () => ({
  getAuthSessionVersion: () => 1,
  useAuthStore: { getState: () => ({ user: { userId: Number(mockOwner.split(":").at(-1)) } }) },
}));
jest.mock("@/api/client", () => ({
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
  ApiError: class ApiError extends Error {
    code: string;
    status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
  },
}));

const base = { cosmetic_id: 1, name: "Khung Sao", type: "AVATAR_FRAME", rarity: "RARE", asset_url: "https://example.invalid/frame.png" } as const;
const item = { ...base, price: 40, owned: false };
const previous = { cosmetic_id: 2, name: "Khung Cũ" };
const get = jest.mocked(api.get);
const post = jest.mocked(api.post);
const put = jest.mocked(api.put);
let mockOwner: string;
let balance: number;
let owned: boolean;
let slot: { cosmetic_id: number; name: string } | undefined;
let root: ReturnType<typeof createRoot>;
const shopPath = "/cosmetics/shop";
const inventoryPath = "/cosmetics/my-inventory";
const shopPayload = () => ({ user_points: balance, items: [{ ...item, owned }] });
const inventoryPayload = () => ({ currently_equipped: { AVATAR_FRAME: slot }, inventory: owned ? [base] : [], summary: { total_unlocked: Number(owned) } });

beforeEach(() => {
  jest.resetAllMocks();
  queryClient.clear();
  queryClient.setDefaultOptions({ queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } });
  mockOwner = "live:1:10";
  balance = 90;
  owned = false;
  slot = undefined;
  root = createRoot();
  get.mockImplementation(async path => path === shopPath ? shopPayload() : inventoryPayload());
});
afterEach(async () => {
  await act(async () => root.unmount());
  queryClient.clear();
});

async function render(node: ReactElement) {
  await act(async () => root.render(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>));
}
async function until(check: () => void) {
  for (let attempt = 0; ; attempt++) {
    try { check(); return; }
    catch (error) {
      if (attempt >= 40) throw error;
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    }
  }
}
const nodes = (type: string) => root.container.queryAll(node => node.type === type);
const button = (title: string) => [...nodes("AppButton"), ...nodes("Chip")].find(node => node.props.title === title);
const action = (name: "buy" | "equip" | "unequip" | "reconcile", slotId?: number) =>
  performCosmeticAction({ owner: mockOwner, item, action: name, slotId });

test("reads use the exact filters, sort, pagination and server cursor", async () => {
  const signal = new AbortController().signal;
  const shopFilter = { type: "AVATAR_FRAME", sort_by: "PRICE_ASC", limit: 10 } as const;
  const inventoryFilter = { rarity: "RARE", type: "AVATAR_FRAME", only_unlocked: false, limit: 25 } as const;
  get.mockResolvedValueOnce({ ...shopPayload(), pagination: { has_next: true, after: 71 } });
  const page = await getShop(mockOwner, shopFilter, undefined, signal);
  const next = shopOptions(mockOwner, shopFilter).getNextPageParam!(page, [page], undefined, [undefined]);
  expect(next).toBe(71);
  expect(shopOptions(mockOwner, shopFilter).getNextPageParam!(page, [page], 71, [undefined, 71])).toBeUndefined();
  await getShop(mockOwner, shopFilter, next ?? undefined, signal);
  await getInventory(mockOwner, inventoryFilter, 32, signal);
  expect(get.mock.calls).toEqual([
    [shopPath, { ...shopFilter, after: undefined }, { signal }],
    [shopPath, { ...shopFilter, after: 71 }, { signal }],
    [inventoryPath, { ...inventoryFilter, after: 32 }, { signal }],
  ]);
});

test("requires runtime response types and separates shop and inventory filters in cache", async () => {
  get.mockResolvedValueOnce({ ...shopPayload(), user_points: "90" });
  await expect(getShop(mockOwner, {})).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  get.mockResolvedValueOnce({ ...inventoryPayload(), pagination: { has_next: true } });
  await expect(getInventory(mockOwner, {})).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  expect(shopOptions(mockOwner, { sort_by: "PRICE_ASC" }).queryKey).not.toEqual(shopOptions(mockOwner, { sort_by: "NEWEST" }).queryKey);
  expect(inventoryOptions(mockOwner, { only_unlocked: false }).queryKey).not.toEqual(inventoryOptions(mockOwner).queryKey);
});

test("buy sends no body, prevents concurrent writes and refreshes wallet and inventory from the server", async () => {
  let settle!: (value: unknown) => void;
  post.mockImplementation(() => new Promise(resolve => { settle = resolve; }));
  const buying = action("buy");
  await expect(action("buy")).rejects.toMatchObject({ code: "BUSY" });
  await until(() => expect(post).toHaveBeenCalledTimes(1));
  expect(post).toHaveBeenCalledWith("/cosmetics/1/buy", undefined, { skipRefresh: true });
  owned = true;
  balance = 37.5;
  settle({ ...item, owned: true });
  await expect(buying).resolves.toEqual({ status: "bought", synced: true });
  expect(queryClient.getQueryData<InfiniteData<{ user_points: number }>>(shopOptions(mockOwner).queryKey)?.pages[0]?.user_points).toBe(37.5);
  expect(queryClient.getQueryData<InfiniteData<{ inventory: InventoryItem[] }>>(inventoryOptions(mockOwner).queryKey)?.pages[0]?.inventory).toEqual([base]);
  await expect(action("buy")).rejects.toMatchObject({ code: "ACTION_ALREADY_PERFORMED" });
  expect(post).toHaveBeenCalledTimes(1);
});

test.each([
  [400, "1010", "Bạn đã sở hữu vật phẩm này."],
  [409, "1010", "Bạn đã sở hữu vật phẩm này."],
  [403, "3008", "Không đủ Xu để mua vật phẩm."],
  [404, "3007", "Không tìm thấy vật phẩm."],
  [410, "3019", "Vật phẩm đã hết hạn mở bán."],
] as const)("handles buy response %s/%s", async (status, code, message) => {
  const error = new ApiError(code, message, status);
  post.mockRejectedValueOnce(error);
  await expect(action("buy")).rejects.toBe(error);
  expect(cosmeticIssue(error, "buy")).toBe(message);
});

test("timeout with a changed wallet blocks a second purchase until ownership is confirmed", async () => {
  mockOwner = "live:1:20";
  post.mockImplementationOnce(async () => {
    balance = 50;
    throw new ApiError("TIMEOUT", "Timeout", 0);
  });
  await expect(action("buy")).resolves.toMatchObject({ status: "uncertain" });
  expect(needsPurchaseCheck(mockOwner, item)).toBe(true);
  await expect(action("buy")).resolves.toMatchObject({ status: "uncertain" });
  owned = true;
  await expect(action("reconcile")).resolves.toMatchObject({ status: "owned" });
  expect(needsPurchaseCheck(mockOwner, item)).toBe(false);
  expect(post).toHaveBeenCalledTimes(1);
  expect(get.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining([shopPath, inventoryPath]));
});

test("an unrecorded purchase can be started again only after ownership and funds were checked", async () => {
  post.mockRejectedValueOnce(new ApiError("NETWORK", "Disconnected", 0));
  await expect(action("buy")).resolves.toMatchObject({ status: "unowned" });
  expect(post).toHaveBeenCalledTimes(1);
  expect(needsPurchaseCheck(mockOwner, item)).toBe(false);
});

test("equip replaces the confirmed slot, then unequip refreshes the profile from the GET response", async () => {
  owned = true;
  slot = previous;
  const profile = { user_id: 10, frame_url: "https://example.invalid/confirmed.png" };
  const cleared = { user_id: 10, frame_url: null };
  jest.mocked(getMyProfile).mockResolvedValueOnce(profile as Awaited<ReturnType<typeof getMyProfile>>)
    .mockResolvedValueOnce(cleared as Awaited<ReturnType<typeof getMyProfile>>);
  put.mockImplementationOnce(async () => {
    slot = base;
    return { ...base, previous_item: previous, profile_updated: { avatar_frame_url: "https://example.invalid/receipt.png" } };
  }).mockImplementationOnce(async () => {
    slot = undefined;
    return { slot: "AVATAR_FRAME", unequipped_item: base, profile_updated: { avatar_frame_url: null } };
  });
  await expect(action("equip")).rejects.toMatchObject({ code: "SLOT_CHANGED" });
  expect(put).not.toHaveBeenCalled();
  await expect(action("equip", 2)).resolves.toEqual({ status: "equipped", synced: true });
  await expect(action("unequip")).resolves.toEqual({ status: "unequipped", synced: true });
  expect(put.mock.calls).toEqual(["equip", "unequip"].map(name => [`/cosmetics/${name}`, { cosmetic_id: 1 }, { skipRefresh: true }]));
  expect(jest.mocked(acceptProfile).mock.calls).toEqual([[profile, 1], [cleared, 1]]);
  await expect(action("unequip")).rejects.toMatchObject({ code: "ACTION_NOT_ALLOWED" });
  expect(put).toHaveBeenCalledTimes(2);
});

test("rejects unowned or expired inventory items before sending equip", async () => {
  await expect(action("equip")).rejects.toMatchObject({ code: "COSMETIC_NOT_OWNED" });
  get.mockResolvedValueOnce({ ...inventoryPayload(), inventory: [{ ...base, available_until: "2020-01-01T00:00:00Z" }] });
  await expect(action("equip")).rejects.toMatchObject({ code: "COSMETIC_EXPIRED" });
  expect(put).not.toHaveBeenCalled();
});

test("separates cache when switching accounts and discards late reads from the previous session", async () => {
  await queryClient.fetchInfiniteQuery(shopOptions(mockOwner));
  let settle!: (value: unknown) => void;
  get.mockImplementationOnce(() => new Promise(resolve => { settle = resolve; }));
  const stale = getShop(mockOwner, {});
  mockOwner = "live:2:11";
  balance = 6;
  settle({ user_points: 132, items: [] });
  await expect(stale).rejects.toThrow("Session changed");
  await queryClient.fetchInfiniteQuery(shopOptions(mockOwner));
  expect(queryClient.getQueryData<InfiniteData<{ user_points: number }>>(shopOptions(mockOwner).queryKey)?.pages[0]?.user_points).toBe(6);
});

test("sheet confirms the price before buying and offers immediate equip with the prior slot named", async () => {
  slot = previous;
  post.mockImplementationOnce(async () => { owned = true; balance = 50; return { ...item, owned: true }; });
  await render(<CosmeticDetails owner={mockOwner} item={item} shopping owned={false} balance={90}
    equipped={{ AVATAR_FRAME: previous }} canChange onClose={() => {}} onRefresh={() => {}} />);
  await act(async () => button("Mua")!.props.onPress());
  expect(post).not.toHaveBeenCalled();
  expect(nodes("Feedback").some(node => node.props.message === "Mua Khung Sao với 40 Xu?")).toBe(true);
  await act(async () => button("Xác nhận mua")!.props.onPress());
  await until(() => expect(button("Trang bị ngay")).toBeDefined());
  expect(nodes("Feedback").some(node => node.props.message.includes("Khung Cũ"))).toBe(true);
});

test("inventory empty state links to the shop, and read errors have retry", async () => {
  await render(<CosmeticsScreen shopping={false} />);
  const list = () => nodes("FlatList")[0];
  await until(() => expect(list()?.props.ListEmptyComponent.props.children[0].props.title).toBe("Túi đồ còn trống"));
  await act(async () => list()!.props.ListEmptyComponent.props.children[1].props.children.props.onPress());
  expect(router.push).toHaveBeenCalledWith("/cosmetics/shop");
  get.mockRejectedValue(new ApiError("NETWORK", "Network", 0));
  await act(async () => list()!.props.onRefresh());
  await until(() => expect(list()?.props.ListEmptyComponent.props.onRetry).toBeDefined());
  get.mockImplementation(async () => inventoryPayload());
  await act(async () => list()!.props.ListEmptyComponent.props.onRetry());
  await until(() => expect(list()?.props.ListEmptyComponent.props.onRetry).toBeUndefined());
});

test("shop filters, sorting and load more use the server cursor through the screen", async () => {
  get.mockImplementation(async (path, query) => path !== shopPath ? inventoryPayload() : {
    ...shopPayload(), pagination: { has_next: query?.after == null, after: query?.after == null ? 71 : null },
  });
  await render(<CosmeticsScreen shopping />);
  await until(() => expect(button("Tải thêm")).toBeDefined());
  await act(async () => button("Khung avatar")!.props.onPress());
  await act(async () => button("Giá thấp đến cao")!.props.onPress());
  await until(() => expect(button("Tải thêm")?.props.disabled).toBe(false));
  await act(async () => button("Tải thêm")!.props.onPress());
  await until(() => expect(get).toHaveBeenCalledWith(shopPath,
    { type: "AVATAR_FRAME", sort_by: "PRICE_ASC", after: 71, limit: 20 }, expect.anything()));
});

test("image failure renders the fallback and a new URL can load", async () => {
  await render(<CosmeticImage url={base.asset_url} />);
  await act(async () => nodes("Image")[0]!.props.onError());
  expect(nodes("Icon")[0]?.props.name).toBe("image");
  await render(<CosmeticImage url="https://example.invalid/replacement.png" />);
  expect(nodes("Image")).toHaveLength(1);
});
