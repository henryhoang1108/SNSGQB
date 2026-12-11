const mockPost = jest.fn();
const mockGet = jest.fn();
const mockRequest = jest.fn();
const mockUpload = jest.fn();
jest.mock("@/api/client", () => {
  class ApiError extends Error { code: string; status: number; constructor(c: string, m: string, s: number) { super(m); this.code = c; this.status = s; } }
  return { ApiError, api: { post: (...a: unknown[]) => mockPost(...a), get: (...a: unknown[]) => mockGet(...a), upload: (...a: unknown[]) => mockUpload(...a) }, request: (...a: unknown[]) => mockRequest(...a) };
});
jest.mock("@/store/network.store", () => ({ OfflineError: class extends Error {}, useNetworkStore: { getState: () => ({ online: true }) } }));
jest.mock("../src/features/review/service", () => ({ assertReviewer: jest.fn() }));
jest.mock("@/features/questionbank/selection.store", () => ({ questionBankScope: () => "owner" }));
jest.mock("../src/features/social/service", () => ({ assertSocialOwner: jest.fn(), getPost: jest.fn() }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: { getState: () => ({ user: { userId: 1 } }) } }));

import { ApiError } from "@/api/client";
import { applyError, applyRefinement } from "../src/features/review/ai-refine.service";
import { deleteSavedSearch, getSavedSearches, recordSearch } from "../src/features/discovery/service";
import { evidenceProblem, uploadEvidence } from "../src/features/social/report";

beforeEach(() => jest.clearAllMocks());

test("ai-apply sends edit_log_id, approve and audit acknowledgement only when given", async () => {
  mockPost.mockResolvedValue({ question_id: 4, status: "APPLIED" });
  await applyRefinement("owner", 4, { editLogId: 9, approve: true, acknowledged: true });
  expect(mockPost).toHaveBeenCalledWith("/questions/4/ai-apply", { edit_log_id: 9, approve: true, audit_acknowledged: true });
  await applyRefinement("owner", 4, { editLogId: 9, approve: false });
  expect(mockPost).toHaveBeenLastCalledWith("/questions/4/ai-apply", { edit_log_id: 9, approve: false });
  expect(applyError(new ApiError("X", "", 422))).toMatch(/xác nhận đã tự rà soát/);
  expect(applyError(new ApiError("X", "", 412))).toMatch(/đã thay đổi/);
});

test("saved searches: read, record only confirmed terms, delete by id", async () => {
  mockGet.mockResolvedValue({ saved_searches: [{ saved_search_id: 3, query_text: "OOP" }], trending_searches: ["Java"] });
  await expect(getSavedSearches("owner")).resolves.toMatchObject({ trending_searches: ["Java"] });
  await recordSearch("owner", " a ");
  expect(mockRequest).not.toHaveBeenCalled();
  await recordSearch("owner", "  Java Core ");
  expect(mockRequest).toHaveBeenCalledWith("/search/saved", { method: "POST", body: { query: "Java Core" }, skipRefresh: true });
  await deleteSavedSearch("owner", 3);
  expect(mockRequest).toHaveBeenLastCalledWith("/search/saved/3", { method: "DELETE", skipRefresh: true });
});

test("report evidence validates type and size and returns the private key", async () => {
  expect(evidenceProblem({ uri: "x", mimeType: "image/heic" })).toMatch(/PNG, JPEG, GIF hoặc WebP/);
  expect(evidenceProblem({ uri: "x", mimeType: "image/png", fileSize: 6 * 1024 * 1024 })).toMatch(/5 MB/);
  mockUpload.mockResolvedValue({ key: "report-evidence/1/abc" });
  await expect(uploadEvidence("owner", { uri: "file://a.png", mimeType: "image/png", fileSize: 10 })).resolves.toBe("report-evidence/1/abc");
  expect(mockUpload.mock.calls[0][0]).toBe("/report/evidence");
});

test("reports accept COMMENT and USER targets and refuse self-reports", async () => {
  const { reportPost } = require("../src/features/social/report");
  mockPost.mockResolvedValue({ report_id: 1, target_type: "COMMENT", target_id: 5, status: "PENDING" });
  await reportPost("owner", { target_type: "COMMENT", target_id: 5, violation_type: "SPAM" }, 2);
  expect(mockPost).toHaveBeenCalledWith("/report", { target_type: "COMMENT", target_id: 5, violation_type: "SPAM" }, { skipRefresh: true });
  await expect(reportPost("owner", { target_type: "COMMENT", target_id: 6, violation_type: "SPAM" }, 1)).rejects.toThrow("bình luận của chính mình");
  await expect(reportPost("owner", { target_type: "USER", target_id: 1, violation_type: "SPAM" })).rejects.toThrow("chính mình");
});
