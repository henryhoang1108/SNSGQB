jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/api/client", () => {
  class ApiError extends Error {
    code: string; status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
  }
  return { ApiError, api: { get: jest.fn() } };
});
jest.mock("@/store/network.store", () => ({ OfflineError: class OfflineError extends Error {} }));
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: jest.fn(() => 1), useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
import { ApiError } from "@/api/client";
import { getAuthSessionVersion, useAuthStore } from "@/store/auth.store";
import { OfflineError } from "@/store/network.store";
import { questionBankScope, useCourseClassSelection } from "../src/features/questionbank/selection.store";
import { catalogErrorMessage, questionBankKey, readCatalogForScope, retryCatalog } from "../src/features/questionbank/queries";

const user = { userId: 11, fullName: "Test Student", username: "test", role: "STUDENT" as const };
const courseClass = { course_class_id: 7, class_code: "L07", subject_id: 10, can_propose: false };
beforeEach(() => {
  jest.mocked(getAuthSessionVersion).mockReturnValue(1);
  useAuthStore.setState({ user });
  useCourseClassSelection.getState().clear();
});
test("stores the selected class and current owner without changing backend eligibility", () => {
  const scope = questionBankScope()!;
  useCourseClassSelection.getState().select(courseClass, scope);
  expect(useCourseClassSelection.getState().selected).toEqual(courseClass);
  expect(useCourseClassSelection.getState().owner).toBe(scope);
});
test("rejects missing IDs and stale navigation callbacks", () => {
  const scope = questionBankScope()!;
  expect(() => useCourseClassSelection.getState().select({}, scope)).toThrow("thiếu mã định danh");
  jest.mocked(getAuthSessionVersion).mockReturnValue(2);
  expect(() => useCourseClassSelection.getState().select(courseClass, scope)).toThrow("Phiên đăng nhập");
});
test("logout synchronously purges the previous account's class selection", () => {
  useCourseClassSelection.getState().select(courseClass, questionBankScope()!);
  useAuthStore.setState({ user: null });
  expect(useCourseClassSelection.getState().selected).toBeNull();
  expect(useCourseClassSelection.getState().owner).toBeNull();
});
test("changing accounts also purges selection and changes the query cache key", () => {
  const before = questionBankScope()!;
  useCourseClassSelection.getState().select(courseClass, before);
  useAuthStore.setState({ user: { ...user, userId: 22 } });
  expect(useCourseClassSelection.getState().selected).toBeNull();
  expect(questionBankKey(before, "classes")).not.toEqual(questionBankKey(questionBankScope(), "classes"));
});
test("a new session for the same user cannot reuse the previous session key", () => {
  const before = questionBankScope()!;
  jest.mocked(getAuthSessionVersion).mockReturnValue(2);
  useAuthStore.setState({ user: { ...user } });
  expect(questionBankKey(before, "subjects")).not.toEqual(questionBankKey(questionBankScope(), "subjects"));
});
test("late API results after logout are discarded before reaching the query cache", async () => {
  let finish!: (value: typeof courseClass[]) => void;
  const pending = readCatalogForScope(questionBankScope(), () => new Promise<typeof courseClass[]>(resolve => { finish = resolve; }));
  useAuthStore.setState({ user: null });
  finish([courseClass]);
  await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});
test("unauthenticated or stale requests never start a load", async () => {
  const load = jest.fn(async () => []);
  await expect(readCatalogForScope(null, load)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  await expect(readCatalogForScope("old-session", load)).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(load).not.toHaveBeenCalled();
});
test("does not retry unauthorized, forbidden, invalid response or offline errors", () => {
  for (const status of [401, 403]) expect(retryCatalog(0, new ApiError(String(status), "Denied", status))).toBe(false);
  expect(retryCatalog(0, new ApiError("INVALID_RESPONSE", "Bad data", 200))).toBe(false);
  expect(retryCatalog(0, new OfflineError())).toBe(false);
  expect(retryCatalog(0, new Error("Network failed"))).toBe(true);
  expect(retryCatalog(1, new Error("Network failed"))).toBe(false);
});
test("permission and session errors have actionable user messages", () => {
  expect(catalogErrorMessage(new ApiError("401", "Denied", 401))).toContain("phiên được cấp hợp lệ");
  expect(catalogErrorMessage(new ApiError("403", "Denied", 403))).toContain("không có quyền");
  expect(catalogErrorMessage(new ApiError("TIMEOUT", "Yêu cầu quá thời gian chờ", 0))).toContain("quá thời gian chờ");
});
