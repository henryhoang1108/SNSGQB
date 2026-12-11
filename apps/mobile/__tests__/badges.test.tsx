import { act, type ReactElement } from "react";
import { createRoot } from "test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { api, ApiError } from "@/api/client";
import { useBlockState } from "@/features/relationships/block-state";
import { assertNotBlocked, getPublicUser } from "@/features/relationships/service";
import { BadgeImage, BadgePreview } from "@/features/badges/components";
import { badgeCriteria, badgeSchema } from "@/features/badges/model";
import { badgeKeys } from "@/features/badges/queries";
import { BadgeCatalogScreen, BadgeCollectionScreen, BadgeDetailScreen } from "@/features/badges/screens";
import { getBadge, getBadges, getMyBadges, getUserBadges } from "@/features/badges/service";

jest.mock("react-native", () => ({ Image: "Image", View: "View", Text: "Text", Pressable: "Pressable", ActivityIndicator: "ActivityIndicator" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, Stack: { Screen: "StackScreen" }, useLocalSearchParams: jest.fn() }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", EmptyState: "EmptyState",
  ErrorState: "ErrorState", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/store/auth.store", () => ({
  useAuthStore: Object.assign(() => 1, { subscribe: jest.fn() }),
}));
jest.mock("@/features/relationships/queries", () => ({ useRelationOwner: () => mockOwner }));
jest.mock("@/features/relationships/service", () => ({
  assertRelationOwner: (owner: string) => {
    if (owner !== mockOwner) {
      const { ApiError: MockApiError } = jest.requireMock("@/api/client");
      throw new MockApiError("SESSION_CHANGED", "Session changed", 401);
    }
  },
  assertNotBlocked: jest.fn(),
  getPublicUser: jest.fn(),
}));
jest.mock("@/features/questionbank/queries", () => ({ retryCatalog: () => false }));
jest.mock("@/api/client", () => ({
  api: { get: jest.fn() },
  ApiError: class ApiError extends Error {
    code: string;
    status: number;
    constructor(code: string, message: string, status: number) {
      super(message);
      this.code = code;
      this.status = status;
    }
  },
}));

const badge = { badge_id: 4, name: "Nhà sưu tập", badge_tier: "GOLD", icon_url: "https://example.invalid/4.png", active: false };
const earnedAt = "2026-12-01T12:00:00Z";
const earned = { ...badge, earned_at: earnedAt };
const get = jest.mocked(api.get);
let mockOwner: string;
let root: ReturnType<typeof createRoot>;
let cache: QueryClient;

beforeEach(() => {
  jest.resetAllMocks();
  mockOwner = "live:1:1";
  useBlockState.setState({ owner: null, blocked: {}, revision: 0 });
  jest.mocked(useLocalSearchParams).mockReturnValue({});
  root = createRoot();
  cache = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
});
afterEach(async () => {
  await act(async () => root.unmount());
  cache.clear();
});

async function render(screen: ReactElement) {
  await act(async () => root.render(<QueryClientProvider client={cache}>{screen}</QueryClientProvider>));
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
const labels = () => nodes("Text").map(node => node.children.join(""));

test("all four GETs use the authenticated client, validate payloads and keep retired awards", async () => {
  const signal = new AbortController().signal;
  get.mockResolvedValueOnce([badge]).mockResolvedValueOnce(badge).mockResolvedValueOnce([earned]).mockResolvedValueOnce([]);
  await expect(getBadges(mockOwner, signal)).resolves.toEqual([badge]);
  await expect(getBadge(mockOwner, 4, signal)).resolves.toEqual(badge);
  await expect(getMyBadges(mockOwner, signal)).resolves.toEqual([earned]);
  await expect(getUserBadges(mockOwner, 2, signal)).resolves.toEqual([]);
  expect(get.mock.calls).toEqual(["/badges", "/badges/4", "/badges/me", "/badges/users/2"]
    .map(path => [path, undefined, { signal }]));

  get.mockResolvedValueOnce([{ ...earned, earned_at: "yesterday" }]).mockResolvedValueOnce({ ...badge, badge_id: 5 });
  await expect(getMyBadges(mockOwner)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  await expect(getBadge(mockOwner, 4)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});

test("discards a response from a previous login", async () => {
  let resolve!: (value: unknown) => void;
  get.mockImplementationOnce(() => new Promise(settle => { resolve = settle; }));
  const request = getMyBadges(mockOwner);
  mockOwner = "live:2:1";
  resolve([earned]);
  await expect(request).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});

test.each([
  [{ type: "COUNTER_THRESHOLD", threshold: 3 }, ["Đạt ít nhất 3 câu hỏi được duyệt"]],
  [{ type: "STREAK", streak_days: 7 }, ["Duy trì chuỗi 7 ngày liên tiếp"]],
  [{ type: "SUBJECT_MASTERY", subject_code: "IT3290" }, ["Môn học · IT3290"]],
  [{ type: "LEADERBOARD_RANK", target_rank: 2 }, ["Đạt top 2"]],
  [{ type: "MANUAL_GRANT", description: "Đóng góp học kỳ" }, ["Trao thủ công", "Đóng góp học kỳ"]],
  [{ type: "STREAK" }, []],
] as const)("renders only the criteria fields supplied for %o", (criteria, expected) => {
  expect(badgeCriteria(badgeSchema.parse({ ...badge, badge_trigger_event: "APPROVED_QUESTIONS", criteria }))).toEqual(expected);
});

test("personal profile preview opens the latest three awards and the full collection", async () => {
  get.mockResolvedValue([1, 4, 2, 3].map(day => ({ ...earned, badge_id: day, name: `Badge ${day}`, earned_at: `2026-12-0${day}T12:00:00Z` })));
  await render(<BadgePreview />);
  await until(() => expect(labels().filter(label => label.startsWith("Badge"))).toEqual(["Badge 4", "Badge 3", "Badge 2"]));
  const [all, first] = nodes("Pressable");
  await act(async () => all!.props.onPress());
  await act(async () => first!.props.onPress());
  expect(jest.mocked(router.push).mock.calls).toEqual([["/badges"], [{ pathname: "/badges/detail", params: { badgeId: "4" } }]]);
});

test("empty preview can open the catalog and the full collection has an empty state", async () => {
  get.mockResolvedValue([]);
  await render(<BadgePreview />);
  await until(() => expect(labels()).toContain("Bạn chưa đạt huy hiệu nào."));
  await act(async () => nodes("Pressable")[0]!.props.onPress());
  expect(router.push).toHaveBeenCalledWith("/badges/catalog");
  await render(<BadgeCollectionScreen />);
  await until(() => expect(nodes("EmptyState")[0]?.props.title).toBe("Bạn chưa đạt huy hiệu nào"));
});

test("catalog preserves order within each group and hides ownership after a failed refresh", async () => {
  get.mockImplementation(async path => {
    if (path === "/badges") return [badge, { ...badge, badge_id: 6, name: "Mở đầu", active: true }, { ...badge, badge_id: 7, name: "Tiếp nối", active: true }];
    return [earned];
  });
  await render(<BadgeCatalogScreen />);
  await until(() => expect(labels()).toEqual(expect.arrayContaining(["Đang trao", "Ngừng trao", "Đã đạt", "Chưa đạt"])));
  expect(labels().filter(label => ["Mở đầu", "Tiếp nối", badge.name].includes(label))).toEqual(["Mở đầu", "Tiếp nối", badge.name]);
  get.mockRejectedValueOnce(new ApiError("NETWORK", "Network", 0));
  await act(async () => { await cache.invalidateQueries({ queryKey: badgeKeys.mine(mockOwner) }); });
  await until(() => expect(nodes("ErrorState")[0]?.props.message).toBe("Chưa xác định được huy hiệu bạn đã đạt."));
  expect(labels()).not.toContain("Đã đạt");
  expect(labels()).not.toContain("Chưa đạt");
});

test("detail shows earned date, retired status, count and criteria together", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ badgeId: "4" });
  get.mockImplementation(async path => path === "/badges/me" ? [earned] : {
    ...badge, description: "Mô tả", total_earned_users: 0, criteria: { type: "STREAK", streak_days: 7 },
  });
  await render(<BadgeDetailScreen />);
  await until(() => expect(labels()).toEqual(expect.arrayContaining([
    badge.name, "Ngừng trao", "Đã đạt", "Đạt ngày 01/12/2026", "0 người đã đạt", "Mô tả", "Duy trì chuỗi 7 ngày liên tiếp",
  ])));
});

test("missing detail shows 404 state", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ badgeId: "4" });
  get.mockImplementation(async path => {
    if (path === "/badges/me") return [];
    throw new ApiError("3016", "Not found", 404);
  });
  await render(<BadgeDetailScreen />);
  await until(() => expect(nodes("EmptyState")[0]?.props.title).toBe("Không tìm thấy huy hiệu"));
});

test("direct public collection verifies access, and a block immediately hides the data and prevents further reads", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "2" });
  get.mockResolvedValue([earned]);
  await render(<BadgeCollectionScreen />);
  await until(() => expect(labels()).toContain(badge.name));
  expect(assertNotBlocked).toHaveBeenCalledWith(mockOwner, 2, expect.anything());
  expect(getPublicUser).toHaveBeenCalledWith(mockOwner, 2, expect.anything());
  expect(get.mock.calls[0]?.[0]).toBe("/badges/users/2");
  await act(async () => useBlockState.setState({ owner: mockOwner, blocked: { 2: true }, revision: 1 }));
  expect(nodes("EmptyState")[0]?.props.title).toBe("Không thể xem huy hiệu của người dùng này");
  expect(labels()).not.toContain(badge.name);
  await expect(getUserBadges(mockOwner, 2)).rejects.toMatchObject({ status: 403 });
  expect(get).toHaveBeenCalledTimes(1);
});

test("a public collection denies direct navigation when profile access is refused", async () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ userId: "2" });
  jest.mocked(getPublicUser).mockRejectedValue(new ApiError("FORBIDDEN", "Forbidden", 403));
  await render(<BadgeCollectionScreen />);
  await until(() => expect(nodes("EmptyState")[0]?.props.title).toBe("Không thể xem huy hiệu của người dùng này"));
  expect(get).not.toHaveBeenCalled();
});

test("a public profile preview routes with its user ID and hides cached rows when the API refuses access", async () => {
  get.mockResolvedValueOnce([earned]);
  await render(<BadgePreview userId={2} />);
  await until(() => expect(labels()).toContain(badge.name));
  const [all, first] = nodes("Pressable");
  await act(async () => all!.props.onPress());
  await act(async () => first!.props.onPress());
  expect(jest.mocked(router.push).mock.calls).toEqual([
    [{ pathname: "/badges", params: { userId: "2" } }],
    [{ pathname: "/badges/detail", params: { badgeId: "4", userId: "2" } }],
  ]);
  get.mockRejectedValueOnce(new ApiError("FORBIDDEN", "Forbidden", 403));
  await act(async () => { await cache.invalidateQueries({ queryKey: badgeKeys.user(mockOwner, 2, 0) }); });
  await until(() => expect(labels()).toContain("Không thể xem huy hiệu của người dùng này."));
  expect(labels()).not.toContain(badge.name);
});

test("a new account never sees the previous account's cached collection", async () => {
  get.mockResolvedValueOnce([earned]);
  await render(<BadgeCollectionScreen />);
  await until(() => expect(labels()).toContain(badge.name));
  mockOwner = "live:2:8";
  get.mockResolvedValueOnce([]);
  await render(<BadgeCollectionScreen />);
  expect(labels()).not.toContain(badge.name);
  await until(() => expect(nodes("EmptyState")[0]?.props.title).toBe("Bạn chưa đạt huy hiệu nào"));
  expect(cache.getQueryData(badgeKeys.mine("live:1:1"))).toEqual([earned]);
  expect(cache.getQueryData(badgeKeys.mine("live:2:8"))).toEqual([]);
});

test("the existing medal icon replaces an image that fails to load", async () => {
  await render(<BadgeImage url={badge.icon_url} />);
  expect(nodes("Image")[0]?.props.source).toEqual({ uri: badge.icon_url });
  await act(async () => nodes("Image")[0]!.props.onError());
  expect(nodes("Image")).toHaveLength(0);
  expect(nodes("Icon")[0]?.props.name).toBe("medal");
});
