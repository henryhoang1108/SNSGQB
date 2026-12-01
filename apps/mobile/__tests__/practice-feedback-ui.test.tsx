import { act } from "react";
import { createRoot } from "test-renderer";
import QuestionActions from "../src/features/practice/QuestionActions";
import QuestionInsights from "../src/features/practice/QuestionInsights";

const mockMutate = jest.fn();
const mockNext = jest.fn();
let mockRatingsError: { status: number } | undefined;
jest.mock("react-native", () => ({ Text: "Text", View: "View", Pressable: "Pressable" }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput",
  Feedback: "Feedback", ErrorState: "ErrorState", LoadingState: "LoadingState", EmptyState: "EmptyState" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("../src/features/practice/service", () => ({ practiceError: () => "Lỗi" }));
jest.mock("../src/features/practice/queries", () => ({
  usePracticeAction: () => ({ mutate: mockMutate, reset: jest.fn() }),
  useQuestionStatistics: () => ({ data: { total_answer: 4, correct_rate: 0.25,
    rating_summary: { avg_rating: 0, total_ratings: 1, distribution: { "0": 1 } } } }),
  useQuestionRatings: () => ({ error: mockRatingsError, fetchNextPage: mockNext, hasNextPage: true,
    data: { pages: [{ items: [{ user_id: 4, reviewer_name: "Lan", rating: 0, comment: "Saved comment" }] },
      { items: [{ user_id: 4, reviewer_name: "Lan", rating: 0, comment: "Saved comment" }] }] } }),
}));

let root: ReturnType<typeof createRoot>;
beforeEach(() => { root = createRoot(); jest.clearAllMocks(); mockRatingsError = undefined; });
afterEach(async () => { await act(async () => root.unmount()); });
function button(title: string) { return root.container.queryAll(n => n.type === "AppButton" && n.props.title === title)[0]!; }
function texts() {
  return root.container.queryAll(n => n.type === "Text").map(n => [n.props.children].flat().join(""));
}

test("the feedback form maps stars to API values and sends report and rating as independent edits", async () => {
  const question = { question_id: 4, my_interaction: { rated: true, my_rating: 0, rating_comment: "Initial", reported: true } };
  await act(async () => root.render(<QuestionActions owner="owner" sessionId={3} question={question} />));
  const radio = (stars: number) => root.container.queryAll(n => n.type === "Pressable" && n.props.accessibilityLabel === `${stars} sao`)[0]!;
  expect(radio(1).props.accessibilityState.selected).toBe(true);
  const fields = root.container.queryAll(n => n.type === "AppTextInput");
  expect(fields[0]!.props.value).toBe("Initial");
  await act(async () => { radio(5).props.onPress(); fields[0]!.props.onChangeText("Revised"); });
  await act(async () => button("Cập nhật đánh giá").props.onPress());
  expect(mockMutate).toHaveBeenCalledWith({ owner: "owner", sessionId: 3, questionId: 4, action: { kind: "rate", rating: 4, comment: "Revised" } });
  await act(async () => button("Cập nhật báo lỗi").props.onPress());
  expect(mockMutate).toHaveBeenCalledTimes(1);
  await act(async () => fields[1]!.props.onChangeText("  Lỗi ở B  "));
  await act(async () => button("Cập nhật báo lỗi").props.onPress());
  expect(mockMutate).toHaveBeenLastCalledWith({ owner: "owner", sessionId: 3, questionId: 4, action: { kind: "report", description: "Lỗi ở B" } });
});

test("statistics display percent and stars, and inaccessible ratings disappear even with cached pages", async () => {
  await act(async () => root.render(<QuestionInsights questionId={4} />));
  expect(texts()).toEqual(expect.arrayContaining(["Tỷ lệ đúng: 25%", "Đánh giá trung bình: 1/5 sao", "1 sao: 1"]));
  expect(texts().filter(text => text === "Saved comment")).toHaveLength(1);
  await act(async () => button("Tải thêm đánh giá").props.onPress());
  expect(mockNext).toHaveBeenCalledTimes(1);
  mockRatingsError = { status: 403 };
  await act(async () => root.render(<QuestionInsights questionId={4} />));
  expect(texts()).not.toContain("Saved comment");
  expect(button("Tải thêm đánh giá")).toBeUndefined();
});
