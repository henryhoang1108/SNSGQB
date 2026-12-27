jest.mock("../src/components/BackToTop", () => ({ useBackToTop: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), useScrollTopState: () => ({ ref: { current: null }, onScroll: jest.fn(), show: false, scrollTop: jest.fn() }), BackToTopButton: "BackToTopButton" }));
import { act, type ReactElement } from "react";
import { createRoot } from "test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api, ApiError } from "@/api/client";
import { Alert } from "react-native";
import { router } from "expo-router";
import AcademicPredictionScreen from "../src/features/game/AcademicPredictionScreen";
import GameSixScreen from "../src/features/game/GameSixScreen";
import { sendAcademicPrediction } from "../src/features/game/academic-predictions";
import LeaderboardScreen from "../src/features/game/LeaderboardScreen";
import PredictionHistoryScreen from "../src/features/game/PredictionHistoryScreen";

let mockOwner = "session-a";
jest.mock("expo-router", () => ({ useIsFocused: () => true, router: { push: jest.fn() } }));
jest.mock("react-native", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return { Text: "Text", View: "View", Image: "Image", Pressable: "Pressable", RefreshControl: "RefreshControl", Alert: { alert: jest.fn() },
    FlatList: ({ data, renderItem, keyExtractor, refreshControl, ListHeaderComponent, ListEmptyComponent, ListFooterComponent }: any) =>
      React.createElement("FlatList", null, refreshControl, ListHeaderComponent, data.length ? data.map((item: unknown, index: number) =>
        React.createElement(React.Fragment, { key: keyExtractor(item, index) }, renderItem({ item, index }))) : ListEmptyComponent, ListFooterComponent) };
});
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("@/components/ui", () => ({
  AppButton: "AppButton", AppCard: "AppCard", Avatar: "Avatar", EmptyState: "EmptyState",
  ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", AppTextInput: "AppTextInput", ScreenContainer: "ScreenContainer",
}));
jest.mock("@/components/SegmentedControl", () => ({ SegmentedControl: "SegmentedControl" }));
jest.mock("@/components/Chip", () => ({ SearchField: "SearchField", Chip: "Chip" }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/hooks/useDebouncedSearch", () => ({ useDebouncedSearch: (value: string) => value.trim() }));
jest.mock("@/features/questionbank/selection.store", () => ({ questionBankScope: () => mockOwner }));
jest.mock("@/features/questionbank/submissions.queries", () => ({
  useMySubmissions: () => ({ data: { pages: [{ contents: [{ session_id: 41, title: "Đề xuất của tôi" }] }] } }),
}));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: (selector: (state: { user: { role: string } }) => unknown) => selector({ user: { role: "STUDENT" } }) }));
jest.mock("@/store/network.store", () => ({ useNetworkStore: (selector: (state: { online: boolean }) => unknown) => selector({ online: true }) }));
jest.mock("@/features/questionbank/queries", () => ({
  useCatalogScope: () => mockOwner,
  useSubjects: () => ({ data: [{ subject_id: 11, code: "DB", name: "Cơ sở dữ liệu" }, { subject_id: 22, code: "OS", name: "Hệ điều hành" }] }),
  readCatalogForScope: async (owner: string, load: () => Promise<unknown>) => {
    if (owner !== mockOwner) throw new Error("Tài khoản đăng nhập đã thay đổi.");
    const data = await load();
    if (owner !== mockOwner) throw new Error("Tài khoản đăng nhập đã thay đổi.");
    return data;
  },
  retryCatalog: () => false,
}));
jest.mock("@/api/client", () => ({
  api: { get: jest.fn(), post: jest.fn() },
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    constructor(code: string, message: string, status: number) {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
}));

let root: ReturnType<typeof createRoot>;
let client: QueryClient;
const ranking = (user_id: number, full_name: string) => ({ user_id, full_name, rank: user_id, total_points: 25 });

beforeEach(() => {
  mockOwner = "session-a";
  jest.clearAllMocks();
  jest.mocked(api.get).mockReset();
  jest.mocked(api.post).mockReset();
  root = createRoot();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  jest.restoreAllMocks();
});

async function render(element: ReactElement) {
  await act(async () => root.render(<QueryClientProvider client={client}>{element}</QueryClientProvider>));
}
function node(type: string) { return root.container.queryAll(item => item.type === type)[0]; }
function button(title: string) { return root.container.queryAll(item => item.type === "AppButton" && item.props.title === title)[0]; }
function labels(type = "Text") { return root.container.queryAll(item => item.type === type).map(item => item.props.message ?? item.children.join("")); }
async function until(check: () => void) {
  for (let attempt = 0; ; attempt++) {
    try { check(); return; }
    catch (error) {
      if (attempt >= 60) throw error;
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    }
  }
}

test("leaderboard requires a subject before fetching, isolates subject changes and shows my_rank separately", async () => {
  jest.mocked(api.get).mockImplementation(async (_path, params) => ({
    entries: [ranking(1, params?.subject_id === 11 ? "Hạng môn DB" : params?.subject_id === 22 ? "Hạng môn OS" : "Hạng học kỳ")],
    my_rank: { rank: 7, total_points: 12, top_percent: 2.5, total_participants: 50 },
  }));
  await render(<LeaderboardScreen />);
  await until(() => expect(labels()).toContain("Hạng học kỳ"));
  expect(labels()).toEqual(expect.arrayContaining(["Hạng 7 · 12 điểm", "Top 2,5%", "50 người tham gia"]));
  expect(api.get).toHaveBeenLastCalledWith("/games/leaderboard", { period: "SEMESTER", limit: 20 }, expect.anything());
  await act(async () => node("SegmentedControl")!.props.onChange("SUBJECT"));
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(labels()).not.toContain("Hạng học kỳ");
  await act(async () => button("DB · Cơ sở dữ liệu")!.props.onPress());
  await until(() => expect(labels()).toContain("Hạng môn DB"));
  expect(api.get).toHaveBeenLastCalledWith("/games/leaderboard", { period: "SUBJECT", subject_id: 11, limit: 20 }, expect.anything());
  await act(async () => button("Cơ sở dữ liệu")!.props.onPress());
  await act(async () => button("OS · Hệ điều hành")!.props.onPress());
  await until(() => expect(labels()).toContain("Hạng môn OS"));
  expect(labels()).not.toContain("Hạng môn DB");
  expect(api.get).toHaveBeenLastCalledWith("/games/leaderboard", { period: "SUBJECT", subject_id: 22, limit: 20 }, expect.anything());
  await act(async () => node("SegmentedControl")!.props.onChange("SEMESTER"));
  expect(labels()).toContain("Hạng học kỳ");
});

test("leaderboard appends after, prepends before, removes duplicates and stops a repeated cursor", async () => {
  jest.mocked(api.get).mockImplementation(async (_path, params) => ({
    entries: params?.before ? [ranking(1, "Trước")] : params?.after
      ? [ranking(2, "Lặp"), ranking(3, "Sau")] : [{ ...ranking(2, "Lan"), is_current_user: true, frame_url: "https://example.test/frame.png" }],
    pagination: params?.before ? { has_prev: false } : { before: 2, has_prev: true, after: 2, has_next: true },
  }));
  await render(<LeaderboardScreen />);
  await until(() => expect(labels()).toContain("Lan · Bạn"));
  expect(node("Avatar")?.props.frameUri).toBe("https://example.test/frame.png");
  await act(async () => button("Tải thêm")!.props.onPress());
  await until(() => expect(labels()).toContain("Sau"));
  expect(labels()).not.toContain("Lặp");
  expect(button("Tải thêm")).toBeUndefined();
  expect(api.get).toHaveBeenLastCalledWith("/games/leaderboard", { period: "SEMESTER", limit: 20, after: 2 }, expect.anything());
  await act(async () => button("Tải trang trước")!.props.onPress());
  await until(() => expect(labels()).toContain("Trước"));
  expect(api.get).toHaveBeenLastCalledWith("/games/leaderboard", { period: "SEMESTER", limit: 20, before: 2 }, expect.anything());
});

test("leaderboard search finds a person by name and opens the board around their rank", async () => {
  jest.mocked(api.get).mockImplementation(async (path, params) => path === "/games/leaderboard/search"
    ? { entries: [{ ...ranking(42, "Trần Minh"), rank: 42, user_code: "20210042" }], after: "x1" }
    : { entries: params?.anchor_user_id ? [ranking(41, "Hạng 41"), { ...ranking(42, "Trần Minh"), rank: 42 }] : [ranking(1, "Đầu bảng")],
      my_rank: { rank: 7, total_points: 12 } });
  await render(<LeaderboardScreen />);
  await until(() => expect(labels()).toContain("Đầu bảng"));
  await act(async () => node("SearchField")!.props.onChangeText("Minh"));
  await until(() => expect(labels()).toContain("20210042"));
  expect(api.get).toHaveBeenLastCalledWith("/games/leaderboard/search", { period: "SEMESTER", q: "Minh" }, expect.anything());
  expect(labels()).not.toContain("Đầu bảng");
  await act(async () => root.container.queryAll(item => item.type === "Pressable" && item.props.accessibilityLabel?.startsWith("Trần Minh, hạng 42"))[0]!.props.onPress());
  expect(router.push).toHaveBeenLastCalledWith({ pathname: "/social/user", params: { userId: "42" } });
  await act(async () => button("Xem vị trí của Trần Minh trên bảng")!.props.onPress());
  await until(() => expect(labels()).toContain("Hạng 41"));
  expect(api.get).toHaveBeenLastCalledWith("/games/leaderboard", { period: "SEMESTER", anchor_user_id: 42, limit: 20 }, expect.anything());
  expect(labels()).toContain("Đang xem quanh hạng #42 · Trần Minh");
  expect(node("SearchField")!.props.value).toBe("");
  await act(async () => button("Về đầu bảng")!.props.onPress());
  await until(() => expect(labels()).toContain("Đầu bảng"));
});

test("history does not classify a pending false result as wrong and deduplicates later pages", async () => {
  const pending = { prediction_id: 1, status: "PENDING", is_correct: false, game_type: "GAME_1_PARTICIPANTS",
    target_type: "COURSE_CLASS", target_id: 15, prediction_data: { predicted_count: 3 }, target_date: "2026-12-03" };
  jest.mocked(api.get).mockResolvedValueOnce({ contents: [pending], pagination: { has_next: true, after: 1 } })
    .mockResolvedValue({ contents: [pending, { prediction_id: 2, status: "RESOLVED", is_correct: true, actual_data: { count: 3 } },
      { prediction_id: 3, status: "RESOLVED", is_correct: false }] });
  await render(<PredictionHistoryScreen />);
  await until(() => expect(labels("Feedback")).toContain("Đang chờ kết quả"));
  expect(labels("Feedback")).not.toContain("Dự đoán sai");
  expect(labels()).toContain("Lớp học phần · #15");
  expect(labels()).toContain("Ngày mục tiêu · 03/12/2026");
  await act(async () => button("Tải thêm")!.props.onPress());
  await until(() => expect(labels("Feedback")).toEqual(["Đang chờ kết quả", "Dự đoán đúng", "Dự đoán sai"]));
  expect(api.get).toHaveBeenLastCalledWith("/games/my-predictions", { limit: 10, after: 1 }, expect.anything());
});

test("failed history request can be retried and an empty response shows its own state", async () => {
  jest.mocked(api.get).mockRejectedValueOnce(new ApiError("403", "Forbidden", 403)).mockResolvedValue({ contents: [] });
  await render(<PredictionHistoryScreen />);
  await until(() => expect(node("ErrorState")?.props.message).toContain("không có quyền"));
  await act(async () => node("ErrorState")!.props.onRetry());
  await until(() => expect(node("EmptyState")?.props.title).toBe("Bạn chưa có lịch sử dự đoán"));
});

test("switching accounts never shows the old ranking from query cache", async () => {
  let resolve!: (value: unknown) => void;
  jest.mocked(api.get).mockResolvedValueOnce({ entries: [ranking(1, "Tài khoản cũ")] })
    .mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  await render(<LeaderboardScreen />);
  await until(() => expect(labels()).toContain("Tài khoản cũ"));
  mockOwner = "session-b";
  await render(<LeaderboardScreen />);
  expect(labels()).not.toContain("Tài khoản cũ");
  await act(async () => resolve({ entries: [ranking(2, "Tài khoản mới")] }));
  await until(() => expect(labels()).toContain("Tài khoản mới"));
  expect(api.get).toHaveBeenCalledTimes(2);
});

async function press(title: string) {
  await act(async () => button(title)!.props.onPress());
}
async function enter(value: string) {
  await act(async () => node("AppTextInput")!.props.onChangeText(value));
}
async function confirm() {
  const action = jest.mocked(Alert.alert).mock.lastCall?.[2]?.find(item => item.text === "Gửi dự đoán");
  expect(action).toBeDefined();
  await act(async () => action?.onPress?.());
}

test("Game 1 displays server eligibility, validates counts, confirms before POST, and refreshes classes and history", async () => {
  const row = { course_class_id: 11, class_code: "DB01", subject_name: "Cơ sở dữ liệu", lecturer_name: "Giảng viên A", already_predicted: false };
  jest.mocked(api.get).mockResolvedValueOnce([row, { course_class_id: 12, class_code: "DB02", already_predicted: true, predicted_count: 5 }])
    .mockResolvedValue([{ ...row, already_predicted: true, predicted_count: 1_000_000 }]);
  let finish!: (value: unknown) => void;
  jest.mocked(api.post).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const historyKey = ["game-prediction-history", mockOwner];
  client.setQueryData(historyKey, { pages: [] });
  await render(<AcademicPredictionScreen game="game-1" />);
  await until(() => expect(button("DB01")).toBeDefined());
  expect(button("DB01")?.props.description).toContain("Giảng viên A");
  expect(button("DB02")?.props.disabled).toBe(true);
  expect(button("DB02")?.props.description).toContain("Đã dự đoán 5");
  expect(labels("Feedback").some(value => value.includes("22:00"))).toBe(true);
  await press("DB01");
  for (const invalid of ["0", "1.5", "1000001"]) {
    await enter(invalid);
    expect(button("Xem lại dự đoán")?.props.disabled).toBe(true);
  }
  await enter("1000000");
  await press("Xem lại dự đoán");
  expect(api.post).not.toHaveBeenCalled();
  await confirm();
  await confirm();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith("/games/prediction/participants", { course_class_id: 11, predicted_count: 1_000_000 }, { skipRefresh: true });
  expect(labels("Feedback")).not.toContain("Đã gửi dự đoán.");
  await act(async () => finish({ prediction_id: 9, target_id: 11, target_type: "COURSE_CLASS", game_type: "GAME_1_PARTICIPANTS" }));
  await until(() => expect(button("DB01")?.props.description).toContain("Đã dự đoán 1000000"));
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(client.getQueryState(historyKey)?.isInvalidated).toBe(true);
});

test.each([
  [403, "Bạn không thuộc lớp học phần này."],
  [409, "Đã hết hạn hoặc bạn đã dự đoán cho lớp này. Kiểm tra trạng thái lớp."],
])("Game 1 handles POST HTTP %s and refreshes eligibility", async (status, message) => {
  jest.mocked(api.get).mockResolvedValue([{ course_class_id: 12, class_code: "DB02", already_predicted: false }]);
  jest.mocked(api.post).mockRejectedValueOnce(new ApiError(String(status), "Server error", status));
  await render(<AcademicPredictionScreen game="game-1" />);
  await until(() => expect(button("DB02")).toBeDefined());
  await press("DB02"); await enter("8"); await press("Xem lại dự đoán"); await confirm();
  await until(() => expect(labels("Feedback")).toContain(message));
  expect(api.get).toHaveBeenCalledTimes(2);
});

const questionImage = "https://media.example.test/question.png";
const optionImage = "https://media.example.test/option.png";
function gameSixFixture(start = Date.now() - 30_000, end = Date.now() + 90_000) {
  return {
    session_id: 51, week_number: 49, year: 2026, start_time: new Date(start).toISOString(), end_time: new Date(end).toISOString(),
    questions: Array.from({ length: 7 }, (_, i) => ({
      question_id: i + 101, content: `Nội dung câu hỏi ${i + 1}`, source: "LLM", explanation: "Đây là lời giải bí mật",
      image_urls: i === 0 ? [questionImage] : [], options: [{ key: "A", text: "Phương án A", is_correct: true, media_url: i === 0 ? optionImage : null }],
    })),
  };
}
function checkboxes() { return root.container.queryAll(item => item.type === "Pressable" && item.props.accessibilityRole === "checkbox"); }
async function confirmSix() {
  const action = jest.mocked(Alert.alert).mock.lastCall?.[2]?.find(item => item.text === "Nộp dự đoán");
  expect(action).toBeDefined();
  await act(async () => action?.onPress?.());
}

test("Game 6 renders server questions and both image types without caching answer or source fields", async () => {
  jest.mocked(api.get).mockResolvedValueOnce(gameSixFixture());
  await render(<GameSixScreen />);
  await until(() => expect(checkboxes()).toHaveLength(7));
  expect(api.get).toHaveBeenCalledWith("/games/prediction/active-session", undefined, expect.anything());
  expect(labels()).toEqual(expect.arrayContaining(["Lượt chơi · Tuần 49 · 2026", "Nội dung câu hỏi 1", "Câu 7", "A. Phương án A"]));
  expect(root.container.queryAll(n => n.type === "Image").map(n => n.props.source.uri)).toEqual([questionImage, optionImage]);
  expect(JSON.stringify(client.getQueryData(["game-six-session", mockOwner]))).not.toMatch(/explanation|is_correct|"source"/);
  expect(labels("Feedback").some(value => value.startsWith("Thời gian còn lại"))).toBe(true);
  await act(async () => checkboxes()[0]!.props.onPress());
  expect(checkboxes()[0]?.props.accessibilityState.checked).toBe(true);
  expect(labels()).toContain("Đã chọn 1/7 câu");
  await act(async () => checkboxes()[0]!.props.onPress());
  expect(labels()).toContain("Đã chọn 0/7 câu");
});

test("Game 6 GET 404 is an empty state and can be refreshed", async () => {
  jest.mocked(api.get).mockRejectedValueOnce(new ApiError("404", "Not found", 404)).mockResolvedValueOnce(gameSixFixture());
  await render(<GameSixScreen />);
  await until(() => expect(node("EmptyState")?.props.title).toBe("Chưa có lượt Game 6 đang mở"));
  await press("Tải lại lượt chơi");
  await until(() => expect(checkboxes()).toHaveLength(7));
});

test("Game 6 accepts an empty selection, prevents duplicate POST and keeps confirmed status on remount", async () => {
  jest.mocked(api.get).mockResolvedValue(gameSixFixture());
  let finish!: (value: unknown) => void;
  jest.mocked(api.post).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const historyKey = ["game-prediction-history", mockOwner];
  client.setQueryData(historyKey, { pages: [] });
  await render(<GameSixScreen />);
  await until(() => expect(button("Xem lại và nộp dự đoán")?.props.disabled).toBe(false));
  await press("Xem lại và nộp dự đoán");
  await confirmSix(); await confirmSix();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith("/games/prediction/submit", { minigame_session_id: 51, selected_llm_question_ids: [] }, { skipRefresh: true });
  await act(async () => finish({ prediction_id: 1, game_type: "GAME_6_LLM_IDENTIFICATION", target_type: "GAME6_SESSION", target_id: 51 }));
  await until(() => expect(labels("Feedback")).toContain("Đã tham gia lượt chơi này."));
  expect(client.getQueryState(historyKey)?.isInvalidated).toBe(true);
  await render(<></>);
  await render(<GameSixScreen />);
  await until(() => expect(labels("Feedback")).toContain("Đã tham gia lượt chơi này."));
  expect(button("Xem lại và nộp dự đoán")).toBeUndefined();
});

test.each([400, 404])("Game 6 POST HTTP %s blocks another attempt without claiming success", async status => {
  jest.mocked(api.get).mockResolvedValue(gameSixFixture());
  jest.mocked(api.post).mockRejectedValueOnce(new ApiError(String(status), "Server refusal", status));
  await render(<GameSixScreen />);
  await until(() => expect(button("Xem lại và nộp dự đoán")?.props.disabled).toBe(false));
  await act(async () => checkboxes()[2]!.props.onPress());
  await press("Xem lại và nộp dự đoán"); await confirmSix();
  await until(() => expect(labels("Feedback")).toContain(status === 404 ? "Không tìm thấy lượt Game 6." :
    "Lượt chơi đã hết hạn hoặc bạn đã tham gia. Kiểm tra lịch sử dự đoán."));
  expect(labels("Feedback")).not.toContain("Đã tham gia lượt chơi này.");
  expect(button("Xem lại và nộp dự đoán")).toBeUndefined();
  expect(api.post).toHaveBeenCalledWith("/games/prediction/submit", { minigame_session_id: 51, selected_llm_question_ids: [103] }, { skipRefresh: true });
});

test("Game 6 rechecks the deadline in the confirmation dialog before sending", async () => {
  const now = Date.now();
  jest.spyOn(Date, "now").mockReturnValue(now);
  jest.mocked(api.get).mockResolvedValueOnce(gameSixFixture(now - 30_000, now + 60_000));
  await render(<GameSixScreen />);
  await until(() => expect(button("Xem lại và nộp dự đoán")?.props.disabled).toBe(false));
  await press("Xem lại và nộp dự đoán");
  jest.mocked(Date.now).mockReturnValue(now + 60_000);
  await confirmSix();
  expect(api.post).not.toHaveBeenCalled();
  expect(labels("Feedback")).toContain("Lượt chơi đã hết thời gian nộp.");
});

test("Game 2 uses the author's own submission and omits the optional blank category", async () => {
  jest.mocked(api.post).mockResolvedValueOnce({ prediction_id: 10, target_id: 41, target_type: "SESSION", game_type: "GAME_2_APPROVED_QUESTIONS" });
  await render(<AcademicPredictionScreen game="game-2" />);
  await press("Đề xuất của tôi"); await enter("0"); await press("Xem lại dự đoán"); await confirm();
  await until(() => expect(labels("Feedback")).toContain("Đã gửi dự đoán."));
  expect(api.post).toHaveBeenCalledWith("/games/prediction/approved-questions", { session_id: 41, predicted_llm_count: 0 }, { skipRefresh: true });
});

test("Game 4 uses a catalog subject, allows zero, handles 404 and does not confirm a failed request", async () => {
  jest.mocked(api.post).mockRejectedValueOnce(new ApiError("404", "Not found", 404));
  await render(<AcademicPredictionScreen game="game-4" />);
  await press("DB · Cơ sở dữ liệu"); await enter("0"); await press("Xem lại dự đoán"); await confirm();
  await until(() => expect(labels("Feedback")).toContain("Không tìm thấy môn học. Hãy tải lại và chọn lại."));
  expect(labels("Feedback")).not.toContain("Đã gửi dự đoán.");
  expect(api.post).toHaveBeenCalledWith("/games/prediction/bank-size", { subject_id: 11, predicted_bank_size: 0 }, { skipRefresh: true });
});

test("a receipt for another target cannot confirm the prediction", async () => {
  jest.mocked(api.post).mockResolvedValueOnce({ prediction_id: 1, target_id: 22, target_type: "SUBJECT", game_type: "GAME_4_SUBJECT_BANK_SIZE" });
  await expect(sendAcademicPrediction(mockOwner, { game: "game-4", subject_id: 11, predicted_bank_size: 12 }))
    .rejects.toMatchObject({ code: "UNCERTAIN" });
});

test.each([
  ["game-2", "Đề xuất của tôi", 400, "Đề xuất hoặc loại câu hỏi đã chọn không đủ điều kiện. Kiểm tra lại đề xuất và số lượng."],
  ["game-4", "DB · Cơ sở dữ liệu", 409, "Bạn đã gửi dự đoán cho môn học này."],
] as const)("%s shows a localized HTTP %s response without a new success", async (game, choice, status, message) => {
  jest.mocked(api.post).mockRejectedValueOnce(new ApiError(String(status), "Server error", status));
  await render(<AcademicPredictionScreen game={game} />);
  await press(choice); await enter("3"); await press("Xem lại dự đoán"); await confirm();
  await until(() => expect(labels("Feedback")).toContain(message));
  expect(labels("Feedback")).not.toContain("Đã gửi dự đoán.");
  if (status === 409) expect(labels("Feedback")).toContain("Đã tham gia trước đó.");
});
