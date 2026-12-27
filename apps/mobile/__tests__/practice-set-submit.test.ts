jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: () => "scope" }));
jest.mock("../src/features/practice/service", () => ({ ...jest.requireActual("../src/features/practice/service"), sendPracticeAction: (...a: unknown[]) => mockSend(...a) }));
const mockSend = jest.fn();
import { ApiError } from "../src/api/client";
import { submitPracticeSet } from "../src/features/practice/queries";
import { usePracticeState } from "../src/features/practice/practice.store";
import { demoPracticeSession } from "./fixtures/practice";

beforeEach(() => { mockSend.mockReset(); usePracticeState.setState({ owner: "scope", answers: {} }); });

test("Nộp bài sends each chosen answer in turn and records every result", async () => {
  const [q1, q2] = demoPracticeSession().questions!;
  mockSend.mockResolvedValueOnce({ kind: "answer", data: { is_correct: true, correct_answer: "A" } })
    .mockResolvedValueOnce({ kind: "answer", data: { is_correct: false, correct_answer: "B" } });
  const progress: number[] = [];
  const out = await submitPracticeSet("scope", 8401, [{ question: q1!, selected: ["A"] }, { question: q2!, selected: ["C"] }], n => progress.push(n));
  expect(out).toEqual({ sent: 2, failed: 0, correct: 1 });
  expect(progress).toEqual([1, 2]);
  expect(mockSend.mock.calls.map(c => [c[1], c[2].selected])).toEqual([[q1!.question_id, ["A"]], [q2!.question_id, ["C"]]]);
  const answers = usePracticeState.getState().answers;
  expect(answers[`8401:${q1!.question_id}`]).toMatchObject({ blocked: "answered", result: { is_correct: true } });
  expect(answers[`8401:${q2!.question_id}`]).toMatchObject({ blocked: "answered", result: { is_correct: false, correct_answer: "B" } });
});

test("one failed question does not stop the rest and is counted for retry", async () => {
  const [q1, q2] = demoPracticeSession().questions!;
  mockSend.mockRejectedValueOnce(new ApiError("INTERNAL", "boom", 500)).mockResolvedValueOnce({ kind: "answer", data: { is_correct: true, correct_answer: "A" } });
  const out = await submitPracticeSet("scope", 8401, [{ question: q1!, selected: ["A"] }, { question: q2!, selected: ["A"] }]);
  expect(out).toEqual({ sent: 1, failed: 1, correct: 1 });
  expect(mockSend).toHaveBeenCalledTimes(2);
});

test("answered questions are locked in one store update, and repeating it changes nothing", () => {
  const writes = jest.fn(); const stop = usePracticeState.subscribe(writes);
  usePracticeState.getState().markAnswered("scope", ["1:1", "1:2", "1:3"]);
  expect(writes).toHaveBeenCalledTimes(1);
  expect(Object.values(usePracticeState.getState().answers).every(a => a.blocked === "answered")).toBe(true);
  usePracticeState.getState().markAnswered("scope", ["1:1", "1:2"]);
  expect(writes).toHaveBeenCalledTimes(1);
  stop();
});
