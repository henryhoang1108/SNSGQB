jest.mock("@/components/ui", () => ({}));
jest.mock("@/components/design", () => ({}));
jest.mock("@/features/social/TargetReactions", () => ({}));
jest.mock("expo-router", () => ({ router: {}, useLocalSearchParams: () => ({}) }));
jest.mock("../src/features/practice/queries", () => ({}));
jest.mock("../src/features/practice/service", () => ({}));
jest.mock("../src/features/practice/PracticeQuestionCard", () => ({}));
jest.mock("../src/features/practice/practice.store", () => ({}));
import { nextTodo, questionAt } from "../src/features/practice/PracticeSessionScreen";
import { pinnedStemIndex } from "../src/features/practice/PinnedStem";

test("jumps to the next unanswered question, wrapping around and skipping unknown ones", () => {
  expect(nextTodo(["done", "todo", "done", "todo"], 1)).toBe(3);
  expect(nextTodo(["todo", "done", "unknown", "done"], 2)).toBe(0);
  expect(nextTodo(["done", "unknown", "done"], 0)).toBe(-1);
  expect(nextTodo(["todo"], 0)).toBe(-1);
});

test("the number strip follows the card under the reading line while scrolling", () => {
  const tops = [0, 400, 900, 1300];
  expect(questionAt(tops, 0)).toBe(0);
  expect(questionAt(tops, 399)).toBe(0);
  expect(questionAt(tops, 400)).toBe(1);
  expect(questionAt(tops, 5000)).toBe(3);
});

test("a long question pins its text only while its answers are being read", () => {
  const cards = [{ top: 100, height: 900, stemBottom: 300 }, undefined, { top: 1100, height: 500, stemBottom: 120 }];
  expect(pinnedStemIndex(cards, 200)).toBeNull();
  expect(pinnedStemIndex(cards, 450)).toBe(0);
  expect(pinnedStemIndex(cards, 980)).toBeNull();
  expect(pinnedStemIndex(cards, 1250)).toBe(2);
});
