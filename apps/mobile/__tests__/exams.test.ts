jest.mock("@/api/client", () => {
  class ApiError extends Error {
    code: string; status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
  }
  return { ApiError, API_BASE_URL: "http://localhost:8080/api/v1", api: { get: jest.fn(), post: jest.fn() } };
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
import { demoExam, demoExamClasses } from "./fixtures/exams";
import { difficultySchema, examDetailSchema, examListSchema, generateExamSchema, mapGenerateForm, ratioProgress, type GenerateForm } from "../src/features/exams/model";
import { generateExam, loadExam, loadExamBank, loadExamClasses, loadMyExams, requestExamExport, requestSubjectExport } from "../src/features/exams/service";
import { examKeys, recordGeneratedExam } from "../src/features/exams/queries";
import { exportAndShareExam, exportAndShareSubject, exportFileMetadata } from "../src/features/exams/export";
const lecturer = { userId: 1, fullName: "Lecturer", username: "test", role: "LECTURER" as const };
const body = () => ({ subject_id: 101, class_ids: [9501], question_count: 10 });
const form = (): GenerateForm => ({ subjectId: 101, classIds: [9501], title: "", count: "", useDifficulty: false, easy: "0.3", medium: "0.5", hard: "0.2", unclassified: "0", topics: [], shuffle: false, answerKey: false });
const options = { format: "pdf" as const, include_answer_key: false };
const url = "https://storage.example.org/exam.pdf?signature=TEST_ONLY";
let download: jest.Mock; let cancel: jest.Mock;
beforeEach(() => {
  jest.clearAllMocks(); useAuthStore.setState({ user: lecturer }); queryClient.clear();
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
  const topics = [{ key: "12", weight: "0,7" }, { key: "untagged", weight: "0.3" }];
  expect(mapGenerateForm({ ...form(), title: " Test ", count: "20", useDifficulty: true, topics })).toMatchObject({
    title: "Test", question_count: 20, difficulty_distribution: { easy: 0.3, medium: 0.5, hard: 0.2, unclassified: 0 },
    topic_weights: { "12": 0.7, untagged: 0.3 },
  });
});
test("validates required IDs/classes, integer count, difficulty sum and optional topic mapping", () => {
  expect(generateExamSchema.safeParse({ subject_id: 1, class_ids: [] }).success).toBe(false);
  expect(generateExamSchema.safeParse({ subject_id: null, class_ids: [1] }).success).toBe(false);
  for (const question_count of [0, -1, 1.5]) expect(generateExamSchema.safeParse({ ...body(), question_count }).success).toBe(false);
  expect(difficultySchema.safeParse({ easy: 0.5, medium: 0.5, hard: 0.5, unclassified: 0 }).success).toBe(false);
  expect(() => mapGenerateForm({ ...form(), topics: [{ key: "12", weight: "0.5" }, { key: "12", weight: "0.5" }] })).toThrow("không trùng");
  for (const [key, weight] of [["12", "NaN"], ["12", "0.5"], ["Chương 1", "1"], ["0", "1"], ["untagged", "-1"]] as const)
    expect(() => mapGenerateForm({ ...form(), topics: [{ key, weight }] })).toThrow();
  expect(difficultySchema.safeParse({ hard: 1 }).success).toBe(true);
});
test("list/detail accept missing nullable metadata without inventing status/answers", () => {
  expect(examListSchema.parse({ items: [], pagination: { after: null, has_next: false } }).items).toEqual([]);
  expect(examDetailSchema.parse({ exam_id: 1, questions: [{ options: [{ key: "A", text: null }] }] }).questions?.[0]?.options?.[0]).not.toHaveProperty("is_correct");
  expect(examDetailSchema.safeParse({ questions: [{ difficulty: "VERY_HARD" }] }).success).toBe(false);
  const matrices = { difficulty_matrix: { requested: { easy: 1 }, actual: { easy_count: 2 } },
    topic_matrix: { rows: [{ topic_id: null, requested_weight: 1, requested_count: 2, actual_count: 2, actual_by_difficulty: { easy_count: 2 } }] } };
  expect(examDetailSchema.parse(matrices)).toEqual(matrices);
});
test("generate checks current lecturer classes and uses real response ID", async () => {
  await expect(generateExam(questionBankScope()!, body())).resolves.toMatchObject({ exam_id: 8501 });
  expect(api.get).toHaveBeenCalledWith("/lecturer/course-classes/my-classes", undefined, { signal: undefined });
  expect(api.post).toHaveBeenCalledWith("/lecturer/exams/generate", body(), { skipRefresh: true });
});
test("foreign subject or historical class prevents POST", async () => {
  await expect(generateExam(questionBankScope()!, { ...body(), subject_id: 999 })).rejects.toMatchObject({ code: "INVALID_CLASSES" });
  jest.mocked(api.get).mockResolvedValue(demoExamClasses().map(c => ({ ...c, active_semester: false })));
  await expect(generateExam(questionBankScope()!, body())).rejects.toMatchObject({ code: "INVALID_CLASSES" });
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
test("list preserves the subject in both cursor directions and detail uses the requested exam ID", async () => {
  const raw = { items: [demoExam()], pagination: { after: 8501, has_next: true } }; jest.mocked(api.get).mockResolvedValue(raw);
  for (const cursor of [{ after: 20 }, { before: 25 }]) {
    const filters = { subject_id: 101, ...cursor };
    await expect(loadMyExams(questionBankScope()!, filters)).resolves.toMatchObject({ pagination: { after: 8501 } });
    expect(api.get).toHaveBeenLastCalledWith("/lecturer/exams/my-exams", { ...filters, limit: 10 }, { signal: undefined });
  }
  await expect(loadMyExams(questionBankScope()!, { before: 1, after: 2 })).rejects.toThrow();
  await expect(loadMyExams(questionBankScope()!, { limit: 21 })).rejects.toThrow();
  expect(api.get).toHaveBeenCalledTimes(2);
  jest.mocked(api.get).mockResolvedValue(demoExam()); await expect(loadExam(questionBankScope()!, 8501)).resolves.toEqual(demoExam());
  expect(api.get).toHaveBeenLastCalledWith("/lecturer/exams/8501", undefined, { signal: undefined });
  await expect(loadExam(questionBankScope()!, 99)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test("bank summary retains zero stock, per-topic difficulty and the untagged group", async () => {
  const stock = { subject_id: 101, total_questions: 5, statistic: { hard_count: 3 }, topics: [
    { topic_id: 12, topic_name: "CPU", total_questions: 0, statistic: { hard_count: 0 } },
    { topic_id: null, total_questions: 5, statistic: { hard_count: 3 } }] };
  const controller = new AbortController();
  jest.mocked(api.get).mockResolvedValue(stock);
  await expect(loadExamBank(questionBankScope()!, 101, controller.signal)).resolves.toEqual(stock);
  expect(api.get).toHaveBeenCalledWith("/lecturer/exams/question-bank/101/summary", undefined, { signal: controller.signal });
  await expect(loadExamBank(questionBankScope()!, 102)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test("generate cache primes actual ID and invalidates only current owner's list", () => {
  const owner = questionBankScope()!; queryClient.setQueryData(examKeys.list(owner), {}); queryClient.setQueryData(examKeys.list("other"), {});
  recordGeneratedExam(owner, demoExam()); expect(queryClient.getQueryData(examKeys.detail(owner, 8501))).toEqual(demoExam());
  expect(queryClient.getQueryState(examKeys.list(owner))?.isInvalidated).toBe(true); expect(queryClient.getQueryState(examKeys.list("other"))?.isInvalidated).toBe(false);
});
test("export REST is envelope metadata with exact query, not a guessed binary", async () => {
  jest.mocked(api.get).mockResolvedValue({ download_url: url, file_size_mb: 1.2, questions_count: 2 });
  await expect(requestExamExport(questionBankScope()!, 8501, options)).resolves.toMatchObject({ download_url: url });
  expect(api.get).toHaveBeenCalledWith("/lecturer/exams/8501/export", options, { signal: undefined, skipRefresh: true });
});
test("subject study materials use include_answer, download the actual spreadsheet and clear local files", async () => {
  const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const localUrl = "http://localhost:9000/sqb-exports/exports/on-tap-101.xlsx?signature=TEST_ONLY";
  jest.mocked(api.get).mockResolvedValue({ download_url: localUrl, questions_count: 7 });
  download.mockResolvedValue({ status: 200, headers: { "Content-Type": mime } });
  await expect(exportAndShareSubject(questionBankScope()!, 101, { format: "xlsx", include_answer: false }))
    .resolves.toMatchObject({ fileName: "on-tap-101.xlsx", questions_count: 7 });
  expect(api.get).toHaveBeenCalledWith("/lecturer/questions/export", { subject_id: 101, format: "xlsx", include_answer: false },
    { signal: expect.anything(), skipRefresh: true });
  expect(FS.createDownloadResumable).toHaveBeenCalledWith(localUrl, expect.any(String), { headers: {}, sessionType: 1 }, expect.any(Function));
  expect(Sharing.shareAsync).toHaveBeenCalledWith(expect.stringMatching(/on-tap-101\.xlsx$/), { mimeType: mime, dialogTitle: "Lưu hoặc chia sẻ tài liệu ôn tập" });
  expect(FS.deleteAsync).toHaveBeenCalledTimes(2);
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
  await expect(exportAndShareExam(questionBankScope()!, 8501, options)).rejects.toThrow("Không tải được file");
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
test("students cannot access exam reads, generation, or export through a local bypass", async () => {
  useAuthStore.setState({ user: { ...lecturer, role: "STUDENT" } }); const owner = questionBankScope()!;
  await expect(loadMyExams(owner)).rejects.toMatchObject({ status: 403 });
  await expect(loadExam(owner, 8501)).rejects.toMatchObject({ status: 403 });
  await expect(loadExamClasses(owner)).rejects.toMatchObject({ status: 403 });
  await expect(loadExamBank(owner, 101)).rejects.toMatchObject({ status: 403 });
  await expect(requestSubjectExport(owner, 101, { format: "pdf", include_answer: true })).rejects.toMatchObject({ status: 403 });
  await expect(generateExam(owner, body())).rejects.toMatchObject({ status: 403 });
  await expect(exportAndShareExam(owner, 8501, options)).rejects.toMatchObject({ status: 403 });
  expect(api.get).not.toHaveBeenCalled(); expect(api.post).not.toHaveBeenCalled(); expect(FS.createDownloadResumable).not.toHaveBeenCalled(); expect(Sharing.shareAsync).not.toHaveBeenCalled();
});
test("ratio progress distinguishes blank, near, complete and exceeded totals in Vietnamese", () => {
  expect(ratioProgress(["0,8", ""])).toMatchObject({ tone: "info" });
  expect(ratioProgress(["0,8", "0,15"])).toMatchObject({ tone: "warning", message: "Tổng 0,95/1 · Còn thiếu 0,05" });
  expect(ratioProgress(["0,8", "0,2"])).toMatchObject({ tone: "success" });
  expect(ratioProgress(["0,8", "0,3"])).toMatchObject({ tone: "error" });
});
