import { act } from "react";
import { createRoot } from "test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api, ApiError } from "@/api/client";
import { router } from "expo-router";
import CheckInScreen from "../src/features/game/CheckInScreen";
import { useAuthStore } from "@/store/auth.store";

jest.mock("react-native", () => ({ Text: "Text", View: "View", Modal: "Modal", Pressable: "Pressable",
  useWindowDimensions: () => ({ width: 390, fontScale: 1 }) }));
jest.mock("expo-router", () => ({ useIsFocused: () => true, router: { push: jest.fn() } }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/components/ui", () => ({
  AppButton: "AppButton", AppCard: "AppCard", ErrorState: "ErrorState", Feedback: "Feedback",
  LoadingState: "LoadingState", ScreenContainer: "ScreenContainer",
}));
jest.mock("@/features/questionbank/selection.store", () => ({ questionBankScope: () => "owner" }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: jest.fn() }));
jest.mock("@/store/network.store", () => ({ useNetworkStore: (selector: (state: { online: boolean }) => unknown) => selector({ online: true }) }));
jest.mock("@/api/client", () => ({
  api: { get: jest.fn(), post: jest.fn() },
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

const today = "2026-12-02";
const status = { today, has_checked_in_today: false, current_streak: 3, last_check_in_date: "2026-12-01" };
const receipt = { check_in_date: today, coin_earned: 1.5, current_coin_balance: 25.5, current_streak: 4 };
let root: ReturnType<typeof createRoot>;
let client: QueryClient;

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(api.get).mockResolvedValue(status);
  root = createRoot();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
});

function feedback(text: string) { return root.container.queryAll(node => node.type === "Feedback" && node.props.message?.includes(text)); }
function textLabels() { return root.container.queryAll(n => n.type === "Text").map(n => n.children.join("")); }
async function until(check: () => void) {
  for (let attempt = 0; ; attempt++) {
    try { check(); return; }
    catch (error) {
      if (attempt >= 40) throw error;
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    }
  }
}
async function render() {
  await act(async () => root.render(<QueryClientProvider client={client}><CheckInScreen /></QueryClientProvider>));
}

test("entry with an unchecked day automatically submits and shows the dates", async () => {
  let finish!: (value: unknown) => void;
  jest.mocked(api.post).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render();
  await until(() => expect(api.post).toHaveBeenCalledTimes(1));
  expect(textLabels()).toEqual(expect.arrayContaining([
    "Hôm nay · 02/12/2026", "Điểm danh gần nhất · 01/12/2026", "3 ngày liên tiếp",
  ]));
  await act(async () => finish(receipt));
});

test("success refreshes status and displays only the confirmed coins, balance and streak", async () => {
  let settle!: (value: unknown) => void;
  jest.mocked(api.post).mockImplementationOnce(() => new Promise(resolve => { settle = resolve; }));
  jest.mocked(api.get).mockResolvedValueOnce(status).mockResolvedValue({ ...status, has_checked_in_today: true, current_streak: 4, last_check_in_date: today });
  await render();
  await until(() => expect(api.post).toHaveBeenCalledTimes(1));
  await render();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith("/games/check-in", undefined, { skipRefresh: true });
  expect(textLabels()).not.toContain("+1,5 Xu");
  await act(async () => settle(receipt));
  await until(() => expect(textLabels()).toContain("+1,5 Xu"));
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(textLabels()).toEqual(expect.arrayContaining(["4 ngày liên tiếp", "Số dư sau điểm danh · 25,5 Xu"]));
  await act(async () => root.container.queryAll(n => n.type === "AppButton" && n.props.title === "Tiếp tục")[0]!.props.onPress());
  expect(textLabels()).not.toContain("+1,5 Xu");
});

test.each([true, false])("already checked in from GET or POST HTTP 400 (%s)", async configured => {
  jest.mocked(api.get).mockResolvedValue({ ...status, has_checked_in_today: configured });
  jest.mocked(api.post).mockRejectedValue(new ApiError("400", "Already checked in", 400));
  await render();
  await until(() => expect(feedback("Đã điểm danh hôm nay.")).toHaveLength(1));
  expect(api.post).toHaveBeenCalledTimes(configured ? 0 : 1);
  expect(textLabels()).not.toContain("+1,5 Xu");
});

test("GET errors expose retry and POST network errors refresh status before allowing retry", async () => {
  jest.mocked(api.get).mockRejectedValueOnce(new ApiError("NETWORK", "Network error", 0));
  jest.mocked(api.post).mockRejectedValueOnce(new ApiError("NETWORK", "Network error", 0)).mockResolvedValueOnce(receipt);
  await render();
  const error = () => root.container.queryAll(node => node.type === "ErrorState")[0];
  await until(() => expect(error()?.props.onRetry).toBeDefined());
  await act(async () => error()!.props.onRetry());
  await until(() => expect(error()?.props.message).toContain("Chưa xác nhận được lượt điểm danh"));
  expect(api.get).toHaveBeenCalledTimes(3);
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(textLabels()).not.toContain("+1,5 Xu");
  await act(async () => error()!.props.onRetry());
  await until(() => expect(textLabels()).toContain("+1,5 Xu"));
});

test("a 401 explains how to recover and shows no check-in button", async () => {
  jest.mocked(api.get).mockRejectedValue(new ApiError("401", "Unauthorized", 401));
  await render();
  await until(() => expect(root.container.queryAll(node => node.type === "ErrorState")[0]?.props.message).toContain("đăng nhập lại"));
  expect(api.post).not.toHaveBeenCalled();
});

test("a malformed success response cannot award coins or update the streak", async () => {
  jest.mocked(api.post).mockResolvedValueOnce({ ...receipt, coin_earned: "1.5" });
  await render();
  await until(() => expect(root.container.queryAll(n => n.type === "ErrorState")[0]?.props.message).toContain("Chưa xác nhận được kết quả điểm danh"));
  expect(textLabels()).not.toContain("+1,5 Xu");
  expect(textLabels()).toContain("3 ngày liên tiếp");
  expect(api.get).toHaveBeenCalledTimes(2);
});

test("the shortcut grid uses nine distinct icons and opens existing routes", async () => {
  jest.mocked(api.get).mockResolvedValue({ ...status, has_checked_in_today: true });
  await render();
  const tiles = root.container.queryAll(n => n.type === "Pressable");
  expect(tiles).toHaveLength(9);
  expect(new Set(root.container.queryAll(n => n.type === "Icon").map(n => n.props.name)).size).toBe(9);
  for (const tile of tiles) await act(async () => tile.props.onPress());
  expect(jest.mocked(router.push).mock.calls.map(([route]) => route)).toEqual([
    "/badges", "/game/leaderboard", "/cosmetics/shop", "/game/history", "/game/game-1", "/game/game-2", "/game/game-4", "/game/error-reports", "/game/game-6",
  ]);
});

test("lecturers only get badges, the leaderboard and error reports: no games, check-in, shop or prediction history", async () => {
  jest.mocked(useAuthStore).mockImplementation(((selector: (s: unknown) => unknown) => selector({ user: { role: "LECTURER" } })) as never);
  jest.mocked(api.get).mockResolvedValue({ ...status, has_checked_in_today: true });
  await render();
  const routes = root.container.queryAll(n => n.type === "Pressable").map(n => n.props.accessibilityLabel);
  expect(routes).not.toContain("Sinh viên nộp câu hỏi"); expect(routes).not.toContain("Câu hỏi được duyệt");
  expect(routes).toEqual(["Huy hiệu của tôi", "Bảng xếp hạng", "Thợ săn lỗi"]);
  expect(jest.mocked(api.post)).not.toHaveBeenCalled(); // no automatic check-in
  jest.mocked(useAuthStore).mockReset();
});

test("the check-in screen opens the personal badge collection directly", async () => {
  jest.mocked(api.get).mockResolvedValue({ ...status, has_checked_in_today: true });
  await render();
  const link = root.container.queryAll(n => n.type === "Pressable" && n.props.accessibilityLabel === "Huy hiệu của tôi")[0];
  expect(link).toBeDefined();
  await act(async () => link!.props.onPress());
  expect(router.push).toHaveBeenCalledWith("/badges");
});

test("the check-in screen opens the cosmetics shop", async () => {
  jest.mocked(api.get).mockResolvedValue({ ...status, has_checked_in_today: true });
  await render();
  const link = root.container.queryAll(n => n.type === "Pressable" && n.props.accessibilityLabel === "Cửa hàng")[0];
  expect(link).toBeDefined();
  await act(async () => link!.props.onPress());
  expect(router.push).toHaveBeenCalledWith("/cosmetics/shop");
});
