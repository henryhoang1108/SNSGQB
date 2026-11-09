jest.mock("@/demo", () => ({ DEMO_MODE: false }));
jest.mock("@/api/client", () => {
  class ApiError extends Error {
    code: string; status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
  }
  return { ApiError, api: { get: jest.fn() } };
});
import { api, ApiError } from "@/api/client";
import { getEnrolledCourseClasses, getSubjects } from "../src/features/questionbank/service";

const mode = jest.requireMock<{ DEMO_MODE: boolean }>("@/demo");
beforeEach(() => { jest.resetAllMocks(); mode.DEMO_MODE = false; });
test("live subjects GET uses no invented query params and validates the unwrapped array", async () => {
  const signal = new AbortController().signal;
  const list = [{ subject_id: 10, name: "Lập trình", code: "IT01" }];
  jest.mocked(api.get).mockResolvedValue(list);
  await expect(getSubjects(signal)).resolves.toEqual(list);
  expect(api.get).toHaveBeenCalledWith("/subjects", undefined, { signal });
});
test("live enrolled classes use exactly the verified student endpoint", async () => {
  const list = [{ course_class_id: 7, class_code: "L01", subject_id: 10, semester_name: "A", can_propose: false }];
  jest.mocked(api.get).mockResolvedValue(list);
  await expect(getEnrolledCourseClasses()).resolves.toEqual(list);
  expect(api.get).toHaveBeenCalledWith("/sessions/my-enrolled-course-classes", undefined, { signal: undefined });
});
test("empty server lists remain empty and never turn into demo data", async () => {
  jest.mocked(api.get).mockResolvedValue([]);
  await expect(getSubjects()).resolves.toEqual([]);
  await expect(getEnrolledCourseClasses()).resolves.toEqual([]);
});
test("invalid payloads report a response error instead of presenting an empty success", async () => {
  jest.mocked(api.get).mockResolvedValue({ items: [] });
  await expect(getSubjects()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  jest.mocked(api.get).mockResolvedValue([{ active_semester: "yes" }]);
  await expect(getEnrolledCourseClasses()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
});
test.each([401, 403, 0, 500])("propagates transport/auth errors (%i), without a mock-data fallback", async status => {
  const error = new ApiError(status === 0 ? "TIMEOUT" : String(status), "Request failed", status);
  jest.mocked(api.get).mockRejectedValue(error);
  await expect(getSubjects()).rejects.toBe(error);
  await expect(getEnrolledCourseClasses()).rejects.toBe(error);
});
test("demo validates sample arrays without calling the API or fetch", async () => {
  mode.DEMO_MODE = true;
  const fetchMock = jest.spyOn(globalThis, "fetch");
  try {
    expect((await getSubjects()).every(item => item.code?.startsWith("DEMO-"))).toBe(true);
    expect((await getEnrolledCourseClasses()).some(item => item.can_propose === false)).toBe(true);
    expect(api.get).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  } finally { fetchMock.mockRestore(); }
});
