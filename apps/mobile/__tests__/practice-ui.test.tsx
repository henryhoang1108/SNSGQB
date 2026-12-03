jest.mock("../src/features/social/TargetReactions", () => ({ TargetReactions: "TargetReactions" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("react", () => ({ ...jest.requireActual("react"), useEffect: jest.fn() }));
jest.mock("react-native", () => ({ Alert: { alert: jest.fn() }, Text: "Text", View: "View", Pressable: "Pressable", Image: "Image" }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", Feedback: "Feedback" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
jest.mock("../src/features/practice/practice.store", () => ({ usePracticeState: jest.fn() }));
jest.mock("../src/features/practice/queries", () => ({ usePracticeAction: jest.fn() }));
jest.mock("../src/features/practice/service", () => ({ practiceError: (error: Error) => error.message }));
jest.mock("../src/features/practice/QuestionActions", () => "QuestionActions");
jest.mock("../src/features/practice/QuestionInsights", () => "QuestionInsights");
import { router } from "expo-router";
import { Alert } from "react-native";
import { CommentsButton } from "../src/features/social/CommentsButton";
import PracticeQuestionCard from "../src/features/practice/PracticeQuestionCard";
import { AnswerFeedback, Metrics } from "../src/features/practice/components";
import { demoPracticeSession } from "./fixtures/practice";
import { usePracticeState } from "../src/features/practice/practice.store";
import { usePracticeAction } from "../src/features/practice/queries";
import type { PracticeQuestion } from "../src/features/practice/model";

function elements(node: any): any[] {
  if (node == null || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  return [node, ...elements(node.props?.children)];
}
const question = () => demoPracticeSession().questions![0]!;
const render = (q: PracticeQuestion = question()) => PracticeQuestionCard({ owner: "scope", sessionId: 8401, question: q });
let state: any; let mutation: any;
beforeEach(() => {
  jest.clearAllMocks();
  state = { owner: "scope", answers: {}, change: jest.fn(), set: jest.fn() };
  mutation = { isPending: false, mutate: jest.fn(), reset: jest.fn() };
  jest.mocked(usePracticeState).mockReturnValue(state); jest.mocked(usePracticeAction).mockReturnValue(mutation);
});
test("checkbox selection is wired to owner-scoped state, without submitting", () => {
  const boxes = elements(render()).filter(n => n.type === "Pressable");
  expect(boxes).toHaveLength(3); expect(boxes[0].props.accessibilityRole).toBe("checkbox");
  boxes[0].props.onPress(); expect(state.change).toHaveBeenCalledWith("scope", "8401:84011", "A", question().updated_at);
  expect(mutation.mutate).not.toHaveBeenCalled();
});
test("submit uses all selected keys and backend question snapshot", () => {
  state.answers["8401:84011"] = { selected: ["A", "B"], version: question().updated_at };
  const button = elements(render()).find(n => n.type === "AppButton" && n.props.title === "Nộp đáp án");
  expect(button.props.disabled).toBe(false); button.props.onPress();
  expect(mutation.mutate).not.toHaveBeenCalled();
  jest.mocked(Alert.alert).mock.lastCall?.[2]?.find(action => action.text === "Nộp đáp án")?.onPress?.();
  expect(mutation.mutate).toHaveBeenCalledWith({ owner: "scope", sessionId: 8401, questionId: 84011, action: { kind: "answer", question: question(), selected: ["A", "B"] } });
});
test("hidden result is not rendered before answered flag even when fields are present", () => {
  const q = { ...question(), hidden_fields: { correct_answer: "A,B", explanation: "Secret", was_correct: true } };
  expect(elements(render(q)).find(n => n.type === AnswerFeedback).props.result).toBeNull();
  expect(elements(render({ ...q, my_interaction: { answered: true } })).find(n => n.type === AnswerFeedback).props.result).toMatchObject({ is_correct: true });
});
test("pending/uncertain/answered states prevent another answer", () => {
  for (const blocked of ["uncertain", "answered", "stale"]) {
    state.answers["8401:84011"] = { selected: ["A"], blocked, version: question().updated_at };
    expect(elements(render()).find(n => n.props?.title === "Nộp đáp án").props.disabled).toBe(true);
  }
  state.answers["8401:84011"] = { selected: ["A"], version: question().updated_at }; mutation.isPending = true;
  expect(elements(render()).find(n => n.props?.title === "Nộp đáp án").props.disabled).toBe(true);
});
test("a revised question uses fresh solution data and shows the historical choice separately", () => {
  state.answers["8401:84011"] = { blocked: "answered", selected: ["A"], version: question().updated_at,
    result: { is_correct: true, correct_answer: "A", explanation: "Old solution" } };
  const q = { ...question(), updated_at: "2026-11-03T08:00:00Z", my_interaction: { answered: true },
    hidden_fields: { correct_answer: "B", explanation: "Current solution", was_correct: true,
      question_updated_since_answer: true, selected_options: [{ key: "A", text: "Original choice" }] } };
  const tree = elements(render(q));
  expect(tree.find(n => n.type === AnswerFeedback).props.result).toMatchObject({ is_correct: true, correct_answer: "B", explanation: "Current solution" });
  expect(tree.filter(n => n.props.accessibilityRole === "checkbox").every(n => !n.props.accessibilityState.checked)).toBe(true);
  expect(tree.some(n => n.type === "Text" && JSON.stringify(n.props.children).includes("Original choice"))).toBe(true);
});
test("empty selection keeps submitting disabled and a stale callback cannot submit", () => {
  const button = elements(render()).find(n => n.props?.title === "Nộp đáp án");
  expect(button.props.disabled).toBe(true); button.props.onPress(); expect(mutation.mutate).not.toHaveBeenCalled();
});
test("answer feedback displays false correctly and does not invent a correctness value", () => {
  const feedback = elements(AnswerFeedback({ result: { is_correct: false, correct_answer: "C" } })).find(n => n.type === "Feedback");
  expect(feedback.props.message).toContain("Chưa chính xác");
  const unknown = elements(AnswerFeedback({ result: {} })).find(n => n.type === "Feedback");
  expect(unknown.props.message).toContain("không có kết quả");
  expect(AnswerFeedback({ result: null })).toBeNull();
});
test("missing metrics render nothing; real zero values remain visible", () => {
  expect(Metrics({ title: "Distribution", values: null })).toBeNull();
  const rows = elements(Metrics({ title: "Distribution", values: { A: 0 } })).filter(n => n.type === "Text");
  expect(rows.some(n => JSON.stringify(n.props.children).includes('0'))).toBe(true);
});

test("question details open comments with the question target", () => {
  const props = elements(render()).find(n => n.type === CommentsButton).props;
  expect(props).toMatchObject({ type: "QUESTION", id: 84011 });
  CommentsButton(props)?.props.onPress();
  expect(router.push).toHaveBeenCalledWith({ pathname: "/social/comments", params: { targetType: "QUESTION", targetId: "84011" } });
});
