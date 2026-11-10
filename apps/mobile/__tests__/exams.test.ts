jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/api/client", () => {
  class ApiError extends Error {
    code: string; status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
  }
  return { ApiError, api: { get: jest.fn(), post: jest.fn() } };
});
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: jest.fn(() => 1), useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
jest.mock("@/store/network.store", () => ({ OfflineError: class OfflineError extends Error {} }));
jest.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", FileSystemSessionType: { FOREGROUND: 1 },
  createDownloadResumable: jest.fn(), getInfoAsync: jest.fn(), moveAsync: jest.fn(), deleteAsync: jest.fn() }));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
import * as FS from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { api, ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { demoExam, demoExamClasses } from "../src/features/exams/demo";
import { difficultySchema, examDetailSchema, examListSchema, generateExamSchema, mapGenerateForm, type GenerateForm } from "../src/features/exams/model";
import { generateExam, loadExam, loadExamClasses, loadMyExams, requestExamExport } from "../src/features/exams/service";
import { examKeys, recordGeneratedExam } from "../src/features/exams/queries";
import { exportAndShareExam, exportFileMetadata } from "../src/features/exams/export";
const mode = jest.requireMock<{ DEMO_MODE: boolean }>("@/demo");
const lecturer = { userId: 1, fullName: "Lecturer", username: "test", role: "LECTURER" as const };
const body = () => ({ subject_id: 101, class_ids: [9501], question_count: 10 });
const form = (): GenerateForm => ({ subjectId: 101, classIds: [9501], title: "", count: "", useDifficulty: false, easy: "0.3", medium: "0.5", hard: "0.2", unclassified: "0", topics: [], shuffle: false, answerKey: false });
const options = { format: "pdf" as const, include_answer_key: false, paper_size: "A4" as const };
const url = "https://storage.example.org/exam.pdf?signature=TEST_ONLY";
let download: jest.Mock; let cancel: jest.Mock;
beforeEach(() => {
  jest.clearAllMocks(); mode.DEMO_MODE = false; useAuthStore.setState({ user: lecturer }); queryClient.clear();
  jest.mocked(api.get).mockResolvedValue(demoExamClasses()); jest.mocked(api.post).mockResolvedValue(demoExam());
  jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(true); jest.mocked(Sharing.shareAsync).mockResolvedValue(undefined);
  jest.mocked(FS.getInfoAsync).mockResolvedValue({ exists: true, uri: "file:///cache/temp", size: 12, isDirectory: false, modificationTime: 0 });
  jest.mocked(FS.moveAsync).mockResolvedValue(undefined); jest.mocked(FS.deleteAsync).mockResolvedValue(undefined);
  download = jest.fn().mockResolvedValue({ status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="exam.pdf"' }, mimeType: "application/pdf" });
  cancel = jest.fn().mockResolvedValue(undefined);
  jest.mocked(FS.createDownloadResumable).mockReturnValue({ downloadAsync: download, cancelAsync: cancel } as any);
});
afterAll(() => queryClient.clear());
test("generate maps only supported fields; blank optional inputs are omitted", () => {
  expect(mapGenerateForm(form())).toEqual({ subject_id: 101, class_ids: [9501], shuffle_options: false, include_answer_key: false });
  expect(mapGenerateForm({ ...form(), title: " Test ", count: "20", useDifficulty: true, topics: [{ name: "Chapter 1", weight: "0.5" }] })).toMatchObject({ title: "Test", question_count: 20, difficulty_distribution: { easy: 0.3, medium: 0.5, hard: 0.2, unclassified: 0 }, topic_weights: { "Chapter 1": 0.5 } });
});
test("validates required IDs/classes, integer count, difficulty sum and optional topic mapping", () => {
  expect(generateExamSchema.safeParse({ subject_id: 1, class_ids: [] }).success).toBe(false);
  expect(generateExamSchema.safeParse({ subject_id: null, class_ids: [1] }).success).toBe(false);
  for (const question_count of [0, -1, 1.5]) expect(generateExamSchema.safeParse({ ...body(), question_count }).success).toBe(false);
  expect(difficultySchema.safeParse({ easy: 0.5, medium: 0.5, hard: 0.5, unclassified: 0 }).success).toBe(false);
  expect(() => mapGenerateForm({ ...form(), topics: [{ name: "A", weight: "1" }, { name: "A", weight: "2" }] })).toThrow("không trùng");
  expect(() => mapGenerateForm({ ...form(), topics: [{ name: "A", weight: "NaN" }] })).toThrow();
});
test("list/detail accept missing nullable metadata without inventing status/answers", () => {
  expect(examListSchema.parse({ items: [], pagination: { after: null, has_next: false } }).items).toEqual([]);
  expect(examDetailSchema.parse({ exam_id: 1, questions: [{ options: [{ key: "A", text: null }] }] }).questions?.[0]?.options?.[0]).not.toHaveProperty("is_correct");
  expect(examDetailSchema.safeParse({ questions: [{ difficulty: "VERY_HARD" }] }).success).toBe(false);
});
test("generate checks current lecturer classes and uses real response ID", async () => {
  await expect(generateExam(questionBankScope()!, body())).resolves.toMatchObject({ exam_id: 8501 });
  expect(api.get).toHaveBeenCalledWith("/lecturer/course-classes/my-classes", undefined, { signal: undefined });
  expect(api.post).toHaveBeenCalledWith("/exams/generate", body(), { skipRefresh: true });
});
test("class subject mismatch prevents POST", async () => {
  await expect(generateExam(questionBankScope()!, { ...body(), subject_id: 999 })).rejects.toMatchObject({ code: "INVALID_CLASSES" });
  expect(api.post).not.toHaveBeenCalled();
});
test("students cannot generate or list lecturer exams/classes even by direct calls", async () => {
  useAuthStore.setState({ user: { ...lecturer, role: "STUDENT" } }); const owner = questionBankScope()!;
  await expect(generateExam(owner, body())).rejects.toMatchObject({ status: 403 });
  await expect(loadMyExams(owner)).rejects.toMatchObject({ status: 403 });
  await expect(loadExamClasses(owner)).rejects.toMatchObject({ status: 403 });
  expect(api.get).not.toHaveBeenCalled(); expect(api.post).not.toHaveBeenCalled();
});

test("students cannot open/export exams through direct service calls", async () => {
  useAuthStore.setState({ user: { ...lecturer, role: "STUDENT" } }); const owner = questionBankScope()!;
  await expect(loadExam(owner, 8501)).rejects.toMatchObject({ status: 403 });
  await expect(exportAndShareExam(owner, 8501, options)).rejects.toMatchObject({ status: 403 });
  expect(api.get).not.toHaveBeenCalled();
});
test.each([400, 401, 403, 409, 500])("generate failure %s is not retried", async status => {
  jest.mocked(api.post).mockRejectedValue(new ApiError("ERROR", "Not enough questions or permission", status));
  await expect(generateExam(questionBankScope()!, body())).rejects.toMatchObject({ status });
  expect(api.post).toHaveBeenCalledTimes(1);
});
test.each(["NETWORK", "TIMEOUT"])("generate %s never fabricates a result", async code => {
  jest.mocked(api.post).mockRejectedValue(new ApiError(code, "Interrupted", 0));
  await expect(generateExam(questionBankScope()!, body())).rejects.toMatchObject({ code });
});
test("duplicate generate prevented synchronously during preflight", async () => {
  let finish!: (v: unknown) => void; const owner = questionBankScope()!;
  jest.mocked(api.get).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = generateExam(owner, body()); await expect(generateExam(owner, body())).rejects.toThrow("Đang tạo");
  finish(demoExamClasses()); await pending; expect(api.post).toHaveBeenCalledTimes(1);
});
test("list uses documented cursor limit and detail ID must match", async () => {
  const raw = { items: [demoExam()], pagination: { after: 8501, has_next: true } }; jest.mocked(api.get).mockResolvedValue(raw);
  await expect(loadMyExams(questionBankScope()!, 20)).resolves.toMatchObject({ pagination: { after: 8501 } });
  expect(api.get).toHaveBeenCalledWith("/exams/my-exams", { after: 20, limit: 10 }, { signal: undefined });
  jest.mocked(api.get).mockResolvedValue(demoExam()); await expect(loadExam(questionBankScope()!, 8501)).resolves.toEqual(demoExam());
  await expect(loadExam(questionBankScope()!, 99)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test("generate cache primes actual ID and invalidates only current owner's list", () => {
  const owner = questionBankScope()!; queryClient.setQueryData(examKeys.list(owner), {}); queryClient.setQueryData(examKeys.list("other"), {});
  recordGeneratedExam(owner, demoExam()); expect(queryClient.getQueryData(examKeys.detail(owner, 8501))).toEqual(demoExam());
  expect(queryClient.getQueryState(examKeys.list(owner))?.isInvalidated).toBe(true); expect(queryClient.getQueryState(examKeys.list("other"))?.isInvalidated).toBe(false);
});
test("export REST is envelope metadata with exact query, not a guessed binary", async () => {
  jest.mocked(api.get).mockResolvedValue({ download_url: url, file_size_mb: 1.2, questions_count: 2 });
  await expect(requestExamExport(questionBankScope()!, 8501, options)).resolves.toMatchObject({ download_url: url });
  expect(api.get).toHaveBeenCalledWith("/exams/8501/export", options, { signal: undefined, skipRefresh: true });
});
test("expired or insecure export link is rejected before download", async () => {
  jest.mocked(api.get).mockResolvedValue({ download_url: url, expires_at: "2020-01-01T00:00:00Z" });
  await expect(requestExamExport(questionBankScope()!, 8501, options)).rejects.toThrow("hết hạn");
  jest.mocked(api.get).mockResolvedValue({ download_url: "http://storage.example.org/a.pdf" });
  await expect(requestExamExport(questionBankScope()!, 8501, options)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test("file format uses actual case-insensitive headers and sanitized disposition", () => {
  expect(exportFileMetadata({ "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="../../exam.xlsx"' }, url)).toEqual({ name: "exam.pdf", mime: "application/pdf" });
  expect(exportFileMetadata({ "content-type": "application/octet-stream", "content-disposition": "attachment; filename*=UTF-8''Exam%20test.xlsx" }, url).name).toBe("Exam test.xlsx");
  expect(() => exportFileMetadata({ "Content-Type": "text/html" }, url)).toThrow();
  expect(() => exportFileMetadata({}, "https://storage.example.org/unknown")).toThrow();
});
test("downloads presigned URL without bearer, shares correct MIME and cleans cache", async () => {
  jest.mocked(api.get).mockResolvedValue({ download_url: url }); const progress = jest.fn();
  await expect(exportAndShareExam(questionBankScope()!, 8501, options, progress)).resolves.toMatchObject({ fileName: "exam.pdf", mimeType: "application/pdf" });
  expect(FS.createDownloadResumable).toHaveBeenCalledWith(url, expect.stringContaining("file:///cache/"), { headers: {}, sessionType: 1 }, expect.any(Function));
  const onProgress = jest.mocked(FS.createDownloadResumable).mock.calls[0]![3]!; onProgress({ totalBytesWritten: 5, totalBytesExpectedToWrite: 10 }); expect(progress).toHaveBeenCalledWith(0.5);
  expect(Sharing.shareAsync).toHaveBeenCalledWith(expect.stringMatching(/exam\.pdf$/), { mimeType: "application/pdf", dialogTitle: "Lưu hoặc chia sẻ đề thi" });
  expect(FS.deleteAsync).toHaveBeenCalledTimes(2);
});
test.each([403, 404, 500])("failed binary download %s never shares fake file", async status => {
  jest.mocked(api.get).mockResolvedValue({ download_url: url }); download.mockResolvedValue({ status, headers: {}, mimeType: null });
  await expect(exportAndShareExam(questionBankScope()!, 8501, options)).rejects.toThrow(`HTTP ${status}`);
  expect(Sharing.shareAsync).not.toHaveBeenCalled(); expect(FS.deleteAsync).toHaveBeenCalled();
});
test("empty file and native errors containing signed URLs never show successful download", async () => {
  jest.mocked(api.get).mockResolvedValue({ download_url: url }); jest.mocked(FS.getInfoAsync).mockResolvedValue({ exists: false, uri: "file:///cache/temp", isDirectory: false });
  await expect(exportAndShareExam(questionBankScope()!, 8501, options)).rejects.toThrow("rỗng");
  download.mockRejectedValue(new Error(`Download failed: ${url}`));
  await expect(exportAndShareExam(questionBankScope()!, 8501, options)).rejects.not.toThrow("TEST_ONLY");
  expect(Sharing.shareAsync).not.toHaveBeenCalled();
});
test("download timeout cancels and cleans up without sharing", async () => {
  jest.useFakeTimers();
  try {
    jest.mocked(api.get).mockResolvedValue({ download_url: url }); let began!: () => void;
    const started = new Promise<void>(resolve => { began = resolve; });
    download.mockImplementation(() => { began(); return new Promise(() => {}); });
    const pending = exportAndShareExam(questionBankScope()!, 8501, options);
    const assertion = expect(pending).rejects.toThrow("quá thời gian");
    await started; await jest.advanceTimersByTimeAsync(120_000); await assertion;
    expect(cancel).toHaveBeenCalled(); expect(FS.deleteAsync).toHaveBeenCalled(); expect(Sharing.shareAsync).not.toHaveBeenCalled();
  } finally { jest.useRealTimers(); }
});
test("unsupported sharing fails before downloading a file", async () => {
  jest.mocked(api.get).mockResolvedValue({ download_url: url }); jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(false);
  await expect(exportAndShareExam(questionBankScope()!, 8501, options)).rejects.toThrow("không hỗ trợ");
  expect(FS.createDownloadResumable).not.toHaveBeenCalled();
});
test("simultaneous export is blocked, rather than opening two share sheets", async () => {
  jest.mocked(api.get).mockResolvedValue({ download_url: url }); let finish!: (v: unknown) => void; let began!: () => void;
  const started = new Promise<void>(resolve => { began = resolve; });
  download.mockImplementation(() => new Promise(resolve => { finish = resolve; began(); }));
  const owner = questionBankScope()!; const pending = exportAndShareExam(owner, 8501, options); await started;
  await expect(exportAndShareExam(owner, 8501, options)).rejects.toThrow("Đang tải");
  finish({ status: 200, headers: { "Content-Type": "application/pdf" }, mimeType: "application/pdf" });
  await pending; expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
});
test("account switch during download cancels, cleans files and prevents sharing", async () => {
  jest.mocked(api.get).mockResolvedValue({ download_url: url }); let finish!: (v: unknown) => void; let began!: () => void;
  const started = new Promise<void>(resolve => { began = resolve; });
  download.mockImplementation(() => new Promise(resolve => { finish = resolve; began(); }));
  const pending = exportAndShareExam(questionBankScope()!, 8501, options); await started;
  useAuthStore.setState({ user: { ...lecturer, userId: 2 } }); finish(undefined);
  await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" }); expect(cancel).toHaveBeenCalled(); expect(Sharing.shareAsync).not.toHaveBeenCalled();
});
test.each(["list", "detail", "generate"])("late %s response after logout cannot populate new account data", async kind => {
  let finish!: (v: unknown) => void; const owner = questionBankScope()!; let pending: Promise<unknown>;
  if (kind === "generate") {
    let began!: () => void; const started = new Promise<void>(resolve => { began = resolve; });
    jest.mocked(api.post).mockImplementation(() => new Promise(resolve => { finish = resolve; began(); })); pending = generateExam(owner, body()); await started;
  } else {
    jest.mocked(api.get).mockImplementation(() => new Promise(resolve => { finish = resolve; })); pending = kind === "list" ? loadMyExams(owner) : loadExam(owner, 8501);
  }
  useAuthStore.setState({ user: null }); finish(kind === "list" ? { items: [] } : demoExam());
  await expect(pending).rejects.toMatchObject({ code: "SESSION_CHANGED" }); recordGeneratedExam(owner, demoExam()); expect(queryClient.getQueryData(examKeys.detail(owner, 8501))).toBeUndefined();
});
test("demo shows exam/classes without API but refuses generate and export/download", async () => {
  mode.DEMO_MODE = true; const owner = questionBankScope()!;
  await expect(loadMyExams(owner)).resolves.toMatchObject({ items: [{ exam_id: 8501 }] }); await expect(loadExam(owner, 8501)).resolves.toEqual(demoExam()); await expect(loadExamClasses(owner)).resolves.toEqual(demoExamClasses());
  await expect(generateExam(owner, body())).rejects.toThrow("Demo"); await expect(exportAndShareExam(owner, 8501, options)).rejects.toThrow("Demo");
  expect(api.get).not.toHaveBeenCalled(); expect(api.post).not.toHaveBeenCalled(); expect(FS.createDownloadResumable).not.toHaveBeenCalled(); expect(Sharing.shareAsync).not.toHaveBeenCalled();
});
