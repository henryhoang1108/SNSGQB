jest.mock("react-native", () => ({ Text: "Text", View: "View" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/components/Chip", () => ({ Chip: "Chip", SearchField: "SearchField" }));
jest.mock("@/components/PressableCard", () => ({ PressableCard: "PressableCard", ListHero: "ListHero" }));
jest.mock("@/components/SegmentedControl", () => ({ SegmentedControl: "SegmentedControl" }));
jest.mock("@/components/ui", () => ({
  AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", EmptyState: "EmptyState",
  ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer",
}));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {} }) }));
jest.mock("@/store/network.store", () => ({ OfflineError: class OfflineError extends Error {} }));
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: () => 1, useAuthStore: create(() => ({ user: null, hydrated: true })) };
});
jest.mock("@/api/client", () => ({
  ApiError: class ApiError extends Error {
    code: string; status: number;
    constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; }
  },
  api: { get: jest.fn(), post: jest.fn() },
}));
jest.mock("../src/features/questionbank/components", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return { CatalogList: <T,>({ header, items, renderItem, itemKey }: {
    header: React.ReactElement; items: T[]; renderItem: (item: T) => React.ReactElement; itemKey: (item: T, i: number) => string;
  }) => React.createElement("CatalogList", null, header, items.map((item, i) =>
    React.createElement(React.Fragment, { key: itemKey(item, i) }, renderItem(item)))) };
});

import { act, type ReactElement } from "react";
import { createRoot } from "test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { api } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import TeachingClassesScreen from "../src/features/questionbank/TeachingClassesScreen";
import CreateCourseClassScreen from "../src/features/questionbank/CreateCourseClassScreen";
import CourseClassDetailScreen from "../src/features/questionbank/CourseClassDetailScreen";
import { teachingKeys } from "../src/features/questionbank/teaching-classes.queries";
import { assignClassStudents, createTeachingClass, teachingClass, teachingClasses } from "../src/features/questionbank/teaching-classes.service";
import { enrollmentInput } from "../src/features/questionbank/teaching-classes.model";

const path = "/lecturer/course-classes";
const teacher = { userId: 2, fullName: "Lan", username: "lan", role: "LECTURER" as const };
const course = { course_class_id: 42, class_code: "001", lecturer_id: 2, subject_id: 10, subject_name: "Systems",
  semester_id: 21, semester_name: "2026", active_semester: true, total_students: 0 };
let root: ReturnType<typeof createRoot>;
let client: QueryClient;

beforeEach(() => {
  jest.resetAllMocks();
  useAuthStore.setState({ user: teacher });
  jest.mocked(useLocalSearchParams).mockReturnValue({ classId: "42" });
  root = createRoot();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
});
function render(screen: ReactElement) {
  return act(async () => root.render(<QueryClientProvider client={client}>{screen}</QueryClientProvider>));
}
function button(title: string) {
  return root.container.queryAll(n => (n.type === "AppButton" || n.type === "Chip") && n.props.title === title)[0]
    ?? root.container.queryAll(n => n.type === "PressableCard" && String(n.props.accessibilityLabel).startsWith(title))[0]
    ?? root.container.queryAll(n => n.type === "ListHero" && n.props.action?.title === title).map(n => ({ props: { onPress: n.props.action.onPress, disabled: false } as Record<string, any> }))[0];
}
function field(label: string) { return root.container.queryAll(n => n.type === "AppTextInput" && n.props.label === label)[0]; }
function tabs(label: string) { return root.container.queryAll(n => n.type === "SegmentedControl" && n.props.label === label)[0]; }
async function waitFor(check: () => void) {
  for (let i = 0; i < 80; i++) {
    try { check(); return; }
    catch (e) {
      if (i === 79) throw e;
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    }
  }
}

test("teaching catalog opens detail, filters own history by semester and loads the directory", async () => {
  const previous = { ...course, course_class_id: 40, semester_id: 20, semester_name: "2025", active_semester: false };
  jest.mocked(api.get).mockImplementation(async (url, params) => {
    if (url === path + "/my-classes") return params?.include_history ? [course, previous] : params?.semester_id ? [previous] : [course];
    if (url === path + "/lecturers") return [{ id: 2, full_name: "Linh", student_lecturer_code: "GV2" }];
    if (url === path) return [course];
    throw new Error(url);
  });
  await render(<TeachingClassesScreen />);
  await waitFor(() => expect(button("Xem lớp")).toBeDefined());
  await act(async () => button("Xem lớp")!.props.onPress());
  expect(router.push).toHaveBeenCalledWith({ pathname: "/question/course-classes/[classId]", params: { classId: "42" } });
  await act(async () => button("Mọi học kỳ")!.props.onPress());
  await waitFor(() => expect(button("2025")).toBeDefined());
  await act(async () => button("2025")!.props.onPress());
  await waitFor(() => expect(api.get).toHaveBeenCalledWith(path + "/my-classes", { semester_id: 20 }, expect.anything()));
  await act(async () => tabs("Danh mục giảng dạy")!.props.onChange("all"));
  await waitFor(() => expect(api.get).toHaveBeenCalledWith(path, undefined, expect.anything()));
  await act(async () => tabs("Danh mục giảng dạy")!.props.onChange("lecturers"));
  await waitFor(() => expect(root.container.queryAll(n => n.type === "Text" && n.children.includes("GV2"))).toHaveLength(1));
});

test("creating a class uses the subject catalog, refreshes teaching lists and opens the returned ID", async () => {
  jest.mocked(api.get).mockResolvedValue([{ subject_id: 10, name: "Systems", code: "OS" }]);
  jest.mocked(api.post).mockResolvedValue(course);
  const key = teachingKeys.list(questionBankScope(), { kind: "mine" });
  client.setQueryData(key, []);
  await render(<CreateCourseClassScreen />);
  await act(async () => button("Chọn môn học")!.props.onPress());
  await waitFor(() => expect(button("OS · Systems")).toBeDefined());
  await act(async () => button("OS · Systems")!.props.onPress());
  await act(async () => field("Mã lớp học phần")!.props.onChangeText(" 001 "));
  await act(async () => { button("Tạo lớp")!.props.onPress(); button("Tạo lớp")!.props.onPress(); });
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: "/question/course-classes/[classId]", params: { classId: "42" } }));
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith(path, { class_code: "001", subject_id: 10 }, { skipRefresh: true });
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
});

test("enrolling by code and ID shows the batch result and refetches the roster and class count", async () => {
  let saved = false;
  jest.mocked(api.get).mockImplementation(async url => {
    if (url === path + "/42") return { ...course, total_students: saved ? 1 : 0 };
    if (url === path + "/42/students") return saved ? [{ user_id: 4, student_code: "004", full_name: "Minh" }] : [];
    throw new Error(url);
  });
  jest.mocked(api.post).mockImplementation(async () => {
    saved = true;
    return { total_enrolled: 1, already_enrolled_count: 0, not_found_count: 2, not_found_codes: ["missing"], not_found_user_ids: [999] };
  });
  await render(<CourseClassDetailScreen />);
  await waitFor(() => expect(button("Ghi danh sinh viên")).toBeDefined());
  await act(async () => button("Ghi danh sinh viên")!.props.onPress());
  await act(async () => field("Mã số sinh viên")!.props.onChangeText("004, 004\nmissing"));
  await act(async () => field("Mã số tài khoản sinh viên")!.props.onChangeText("4.7"));
  await act(async () => button("Xác nhận ghi danh")!.props.onPress());
  expect(api.post).not.toHaveBeenCalled();
  await act(async () => field("Mã số tài khoản sinh viên")!.props.onChangeText("4; 4; 999"));
  await act(async () => button("Xác nhận ghi danh")!.props.onPress());
  await waitFor(() => {
    expect(root.container.queryAll(n => n.type === "Text" && n.children.includes("Minh"))).toHaveLength(1);
    expect(root.container.queryAll(n => n.type === "Feedback" && n.props.message?.includes("Đã thêm 1 · Đã có trong lớp 0 · Không tìm thấy 2"))).toHaveLength(1);
    expect(field("Mã số sinh viên")!.props.value).toBe("missing");
    expect(field("Mã số tài khoản sinh viên")!.props.value).toBe("999");
    expect(client.getQueryData(teachingKeys.detail(questionBankScope(), 42))).toMatchObject({ total_students: 1 });
  });
  expect(api.post).toHaveBeenCalledWith(path + "/42/students", { student_codes: ["004", "missing"], student_user_ids: [4, 999] }, { skipRefresh: true });
});

test("a lecturer cannot enroll in a colleague's class, and student service calls send no request", async () => {
  jest.mocked(api.get).mockImplementation(async url => url === path + "/42" ? { ...course, lecturer_id: 9 } : []);
  await render(<CourseClassDetailScreen />);
  await waitFor(() => expect(field("Tìm sinh viên trong lớp")).toBeDefined());
  expect(button("Ghi danh sinh viên")).toBeUndefined();
  await act(async () => { useAuthStore.setState({ user: { ...teacher, role: "STUDENT" } }); });
  jest.mocked(api.get).mockClear();
  await expect(teachingClasses(questionBankScope(), { kind: "all" })).rejects.toMatchObject({ status: 403 });
  await expect(createTeachingClass(questionBankScope(), { class_code: "002", subject_id: 10 })).rejects.toMatchObject({ status: 403 });
  await expect(assignClassStudents(questionBankScope(), 42, { student_user_ids: [4] })).rejects.toMatchObject({ status: 403 });
  expect(api.get).not.toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
});

test("rejects invalid identifiers, mismatched class details and late responses from another session", async () => {
  expect(() => enrollmentInput("", "9007199254740992")).toThrow();
  expect(() => enrollmentInput(" , ", "")).toThrow();
  const owner = questionBankScope();
  jest.mocked(api.get).mockResolvedValue({ course_class_id: 8 });
  await expect(teachingClass(owner, 42)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  jest.mocked(api.get).mockImplementationOnce(async () => {
    useAuthStore.setState({ user: { ...teacher, userId: 8 } });
    return [course];
  });
  await expect(teachingClasses(owner, { kind: "mine" })).rejects.toMatchObject({ code: "SESSION_CHANGED" });
});
