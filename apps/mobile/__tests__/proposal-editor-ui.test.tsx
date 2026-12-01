jest.mock("react", () => ({ ...jest.requireActual("react"), useState: jest.fn((initial: unknown) => [initial, jest.fn()]) }));
jest.mock("react-native", () => ({ Text: "Text", View: "View", Pressable: "Pressable", Alert: { alert: jest.fn() } }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", Feedback: "Feedback" }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("../src/features/questionbank/QuestionImageControl", () => ({ QuestionImageControl: "QuestionImageControl" }));
jest.mock("../src/features/questionbank/QuestionTopicPicker", () => ({ QuestionTopicPicker: "QuestionTopicPicker" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {} }) }));
import { Alert } from "react-native";
import { useState } from "react";
import { ProposalEditor, ProposalQuestionCard } from "../src/features/questionbank/ProposalEditor";
import { QuestionOptionsEditor } from "../src/features/questionbank/QuestionOptionsEditor";
import { newQuestion, type DraftQuestion, type Proposal } from "../src/features/questionbank/proposal.model";

function elements(node: any): any[] {
  if (node == null || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  if (node.type === QuestionOptionsEditor) return elements(QuestionOptionsEditor(node.props));
  return [node, ...elements(node.props?.children)];
}
function setup(overrides: { disabled?: boolean; errors?: Record<string, string>; index?: number; subjectId?: number } = {}) {
  let question: DraftQuestion = { ...newQuestion(), content: "Question", media_urls: ["https://example.invalid/question.png"],
    options: [{ key: "A", text: "First", is_correct: true, media_id: 2 }, { key: "B", text: "Second", is_correct: false, media_url: "https://example.invalid/option.png" }] };
  const update = jest.fn((fn: (q: DraftQuestion) => DraftQuestion) => { question = fn(question); });
  const tree = ProposalQuestionCard({ question, index: 0, disabled: false, errors: {}, update, remove: jest.fn(), ...overrides });
  return { nodes: elements(tree), update, question: () => question };
}
beforeEach(() => jest.clearAllMocks());

test("selecting and clearing a subject topic updates only the question being edited", () => {
  const state = setup({ subjectId: 8 });
  const picker = state.nodes.find(node => node.type === "QuestionTopicPicker");
  expect(picker.props.subjectId).toBe(8);
  picker.props.onChange(14);
  expect(state.question()).toMatchObject({ topic_id: 14, content: "Question" });
  picker.props.onChange(undefined);
  expect(state.question().topic_id).toBeUndefined();
});

test("collapsed questions reveal validation errors instead of hiding invalid inputs", () => {
  const collapsed = setup({ index: 1 });
  expect(collapsed.nodes.some(n => n.props?.label === "Nội dung *")).toBe(false);
  const invalid = setup({ index: 1, errors: { "questions.1.options.0.text": "Required" } });
  expect(invalid.nodes.find(n => n.props?.label === "Nội dung *")).toBeDefined();
  expect(invalid.nodes.find(n => n.props?.accessibilityLabel === "Câu 2: Thu gọn").props.accessibilityState.expanded).toBe(true);
  expect(invalid.nodes.find(n => n.props?.error === "Required")).toBeDefined();
  invalid.nodes.find(n => n.props?.label === "Nội dung *").props.onChangeText("Fixed");
  const setOpen = jest.mocked(useState).mock.results[jest.mocked(useState).mock.results.length - 1]!.value[1];
  expect(setOpen).toHaveBeenCalledWith(true);
});

test("answer checkboxes allow multiple correct answers and preserve media metadata", () => {
  const state = setup();
  const checkbox = state.nodes.find(n => n.props?.accessibilityLabel === "Câu 1, phương án 2 đúng");
  expect(checkbox.props.accessibilityRole).toBe("checkbox");
  checkbox.props.onPress();
  expect(state.question().options.map(o => o.is_correct)).toEqual([true, true]);
  expect(state.question().options[1]?.media_url).toBe("https://example.invalid/option.png");
  expect(state.question().options[0]?.media_id).toBe(2);
});

test("source controls update the DTO boolean without invoking AI or changing content", () => {
  const state = setup();
  state.nodes.find(n => n.props?.title === "Có dùng AI").props.onPress();
  expect(state.question()).toMatchObject({ llm_generated: true, content: "Question" });
  state.nodes.find(n => n.props?.title === "Tự biên soạn").props.onPress();
  expect(state.question().llm_generated).toBe(false);
});

test("editing option text and keys keeps the question and attachment fields", () => {
  const state = setup();
  state.nodes.find(n => n.props?.accessibilityLabel === "Ký hiệu phương án 2").props.onChangeText("C");
  state.nodes.filter(n => n.props?.label === "Nội dung phương án")[1].props.onChangeText("Edited");
  expect(state.question().options[1]).toMatchObject({ key: "C", text: "Edited", media_url: "https://example.invalid/option.png" });
  expect(state.question().media_urls).toEqual(["https://example.invalid/question.png"]);
});

test("changing difficulty and removing an option image preserves the other option's media", () => {
  const state = setup();
  state.nodes.find(n => n.props?.title === "Khó").props.onPress();
  state.nodes.find(n => n.props?.optionNumber === 2).props.onChange([]);
  expect(state.question().difficulty).toBe("HARD");
  expect(state.question().options[0]?.media_id).toBe(2);
  expect(state.question().options[1]?.media_url).toBeUndefined();
});

test("pending submission locks answer/source/edit callbacks", () => {
  const state = setup({ disabled: true });
  state.nodes.find(n => n.props?.accessibilityRole === "checkbox").props.onPress();
  state.nodes.find(n => n.props?.title === "Có dùng AI").props.onPress();
  state.nodes.find(n => n.props?.label === "Nội dung *").props.onChangeText("Late edit");
  expect(state.update).not.toHaveBeenCalled();
});

test("question removal still requires confirmation and preserves other questions", () => {
  let draft: Proposal = { title: "Session", course_class_id: 7, questions: [newQuestion(), { ...newQuestion(), content: "Keep" }] };
  const tree = ProposalEditor({ draft, disabled: false, errors: {}, edit: fn => { draft = fn(draft); } });
  const question = elements(tree).find(n => n.type === ProposalQuestionCard);
  question.props.remove();
  expect(draft.questions).toHaveLength(2);
  jest.mocked(Alert.alert).mock.calls[0]![2]!.find(a => a.text === "Xóa")!.onPress!();
  expect(draft.questions).toHaveLength(1);
  expect(draft.questions[0]?.content).toBe("Keep");
});
