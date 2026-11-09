jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/api/client", () => {
  class ApiError extends Error {
    code: string; status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
  }
  return { ApiError, api: { post: jest.fn() } };
});
jest.mock("../src/features/questionbank/service", () => ({ getEnrolledCourseClasses: jest.fn() }));
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: jest.fn(() => 1), useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
import { api, ApiError } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { getEnrolledCourseClasses } from "../src/features/questionbank/service";
import { newQuestion, proposalSchema, proposalResponseSchema, type Proposal } from "../src/features/questionbank/proposal.model";
import { useProposalDraft } from "../src/features/questionbank/proposal.store";
import { proposalError, submitProposal } from "../src/features/questionbank/proposal.service";

const mode = jest.requireMock<{ DEMO_MODE: boolean }>("@/demo");
const user = { userId: 1, fullName: "Student", username: "student", role: "STUDENT" as const };
function valid(): Proposal {
  return { title: " Phiên ôn tập ", course_class_id: 7, questions: Array.from({ length: 3 }, () => ({ ...newQuestion(), content: "Câu hỏi", options: [{ key: "A", text: "Đúng", is_correct: true }] })) };
}
function start() {
  const owner = questionBankScope()!;
  useProposalDraft.getState().start(owner, 7);
  useProposalDraft.getState().update(owner, valid);
  return { owner, revision: useProposalDraft.getState().revision, input: valid() };
}
beforeEach(() => {
  jest.clearAllMocks(); mode.DEMO_MODE = false;
  useAuthStore.setState({ user }); useProposalDraft.getState().clear();
  jest.mocked(getEnrolledCourseClasses).mockResolvedValue([{ course_class_id: 7, can_propose: true }]);
  jest.mocked(api.post).mockResolvedValue({ session_id: 12, session_code: "S12", status: "PENDING" });
});
test("maps only DTO fields and validates actual minimums, without requiring four options", () => {
  expect(proposalSchema.parse({ ...valid(), fake: true })).toEqual({ ...valid(), title: "Phiên ôn tập" });
  expect(proposalSchema.safeParse({ ...valid(), title: " " }).success).toBe(false);
  expect(proposalSchema.safeParse({ ...valid(), questions: valid().questions.slice(0, 2) }).success).toBe(false);
  expect(proposalSchema.safeParse({ ...valid(), course_class_id: 0 }).success).toBe(false);
});
test("question content, option content, correctness, provenance and confidence are validated", () => {
  for (const changes of [{ content: " " }, { options: [] }, { options: [{ key: "A", text: "", is_correct: true }] }, { options: [{ key: "A", text: "X", is_correct: false }] }, { confidence: 4.1 }, { confidence: NaN }, { llm_generated: undefined }]) {
    expect(proposalSchema.safeParse({ ...valid(), questions: [{ ...valid().questions[0], ...changes }, ...valid().questions.slice(1)] }).success).toBe(false);
  }
});
test("response respects schema enum rather than contradictory description", () => {
  expect(proposalResponseSchema.safeParse({ status: "APPROVED" }).success).toBe(false);
  expect(proposalResponseSchema.safeParse({ status: "REVIEWING" }).success).toBe(true);
});
test("adds, edits and removes questions without mutating the prior draft", () => {
  const { owner } = start(); const before = useProposalDraft.getState().draft!;
  useProposalDraft.getState().update(owner, d => ({ ...d, questions: [...d.questions, newQuestion()] }));
  expect(before.questions).toHaveLength(3);
  expect(useProposalDraft.getState().draft!.questions).toHaveLength(4);
  useProposalDraft.getState().update(owner, d => ({ ...d, questions: d.questions.map((q, i) => i === 0 ? { ...q, content: "Sửa" } : q) }));
  expect(useProposalDraft.getState().draft!.questions[0]!.content).toBe("Sửa");
  useProposalDraft.getState().update(owner, d => ({ ...d, questions: d.questions.slice(1) }));
  expect(useProposalDraft.getState().draft!.questions).toHaveLength(3);
});
test.each([false, undefined])("refuses backend eligibility %s, regardless of active semester", async can_propose => {
  const s = start(); jest.mocked(getEnrolledCourseClasses).mockResolvedValue([{ course_class_id: 7, active_semester: true, can_propose }]);
  await expect(submitProposal(s.owner, s.input, s.revision)).rejects.toMatchObject({ status: 403 });
  expect(api.post).not.toHaveBeenCalled(); expect(useProposalDraft.getState().draft).not.toBeNull();
});
test("refuses a missing class and preserves the draft", async () => {
  const s = start(); jest.mocked(getEnrolledCourseClasses).mockResolvedValue([]);
  await expect(submitProposal(s.owner, s.input, s.revision)).rejects.toMatchObject({ status: 403 });
  expect(api.post).not.toHaveBeenCalled();
});
test("successful server response clears only the submitted revision", async () => {
  const s = start(); await expect(submitProposal(s.owner, s.input, s.revision)).resolves.toMatchObject({ session_id: 12 });
  expect(api.post).toHaveBeenCalledWith("/sessions/propose", proposalSchema.parse(s.input), { skipRefresh: true });
  expect(useProposalDraft.getState().draft).toBeNull();
});
test.each([400, 401, 403, 409, 500])("HTTP %s preserves draft without retry", async status => {
  const s = start(); jest.mocked(api.post).mockRejectedValue(new ApiError("ERROR", "Lỗi server", status));
  await expect(submitProposal(s.owner, s.input, s.revision)).rejects.toMatchObject({ status });
  expect(api.post).toHaveBeenCalledTimes(1); expect(useProposalDraft.getState().draft).not.toBeNull();
});
test.each(["NETWORK", "TIMEOUT"])("%s reports uncertain result and keeps draft", async code => {
  const s = start(); const error = new ApiError(code, "Kết nối lỗi", 0); jest.mocked(api.post).mockRejectedValue(error);
  await expect(submitProposal(s.owner, s.input, s.revision)).rejects.toBe(error);
  expect(proposalError(error)).toContain("chưa xác định"); expect(useProposalDraft.getState().draft).not.toBeNull();
});
test("demo never calls catalog or POST and never fabricates success", async () => {
  mode.DEMO_MODE = true; const s = start();
  await expect(submitProposal(s.owner, s.input, s.revision)).rejects.toThrow("Demo");
  expect(api.post).not.toHaveBeenCalled(); expect(getEnrolledCourseClasses).not.toHaveBeenCalled();
});
test("duplicate submit is blocked even before React rerenders", async () => {
  const s = start(); let finish!: (value: unknown) => void;
  jest.mocked(api.post).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = submitProposal(s.owner, s.input, s.revision); await Promise.resolve();
  await expect(submitProposal(s.owner, s.input, s.revision)).rejects.toThrow("đang được gửi");
  finish({ session_id: 1 }); await pending; expect(api.post).toHaveBeenCalledTimes(1);
});
test.each([null, { ...user, userId: 2 }])("logout/account switch purges draft and rejects old callbacks", async nextUser => {
  const s = start(); useAuthStore.setState({ user: nextUser });
  expect(useProposalDraft.getState().draft).toBeNull();
  useProposalDraft.getState().update(s.owner, valid);
  expect(useProposalDraft.getState().draft).toBeNull();
  await expect(submitProposal(s.owner, s.input, s.revision)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(api.post).not.toHaveBeenCalled();
});
test("late response cannot clear new account draft or return old result", async () => {
  const s = start(); let finish!: (value: unknown) => void;
  jest.mocked(api.post).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = submitProposal(s.owner, s.input, s.revision); await Promise.resolve();
  useAuthStore.setState({ user: { ...user, userId: 2 } }); const next = start();
  finish({ session_id: 1 }); await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(useProposalDraft.getState().owner).toBe(next.owner); expect(useProposalDraft.getState().draft).not.toBeNull();
});
test("malformed success is uncertain and preserves draft", async () => {
  const s = start(); jest.mocked(api.post).mockResolvedValue(null);
  await expect(submitProposal(s.owner, s.input, s.revision)).rejects.toMatchObject({ code: "UNCERTAIN" });
  expect(useProposalDraft.getState().draft).not.toBeNull();
});
