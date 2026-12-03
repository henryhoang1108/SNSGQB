jest.mock("react-native", () => ({ Alert: { alert: jest.fn() }, RefreshControl: "RefreshControl", Switch: "Switch", Text: "Text", View: "View" }));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({ subjectId: "11" }), usePreventRemove: jest.fn() }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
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
    code: string;
    status: number;
    constructor(code: string, message: string, status: number) {
      super(message);
      this.code = code;
      this.status = status;
    }
  },
  api: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));

import { act, useState } from "react";
import { createRoot } from "test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Alert } from "react-native";
import { usePreventRemove } from "expo-router";
import { api, ApiError } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import ManageTopicsScreen from "../src/features/questionbank/ManageTopicsScreen";
import { QuestionTopicPicker } from "../src/features/questionbank/QuestionTopicPicker";
import { SubjectTopics } from "../src/features/questionbank/SubjectTopics";
import { getManagedTopics, getSubjectTopics, saveTopic } from "../src/features/questionbank/topics";

const activePath = "/subjects/11/topics";
const managedPath = "/lecturer" + activePath;
const account = { userId: 2, fullName: "Lan", username: "lan", role: "LECTURER" as const };
let root: ReturnType<typeof createRoot>;
let client: QueryClient;

beforeEach(() => {
  jest.resetAllMocks();
  useAuthStore.setState({ user: account });
  root = createRoot();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
});

function renderScreens() {
  return act(async () => root.render(<QueryClientProvider client={client}>
    <SubjectTopics subjectId={11} /><ManageTopicsScreen />
  </QueryClientProvider>));
}

function button(title: string) {
  return root.container.queryAll(n => n.type === "AppButton" && n.props.title === title)[0];
}
function field() {
  return root.container.queryAll(n => n.type === "AppTextInput" && n.props.label === "Tên chủ đề")[0];
}
async function waitFor(check: () => void) {
  for (let i = 0; i < 50; i++) {
    try { check(); return; }
    catch (error) {
      if (i === 49) throw error;
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    }
  }
}

test("a stale edit retains the draft, reloads explicitly, and saves with the newly read version", async () => {
  let row = { id: 9, name: "Memory", active: true, version: 0 };
  jest.mocked(api.get).mockImplementation(async path => {
    if (path === activePath) return row.active ? [{ id: row.id, name: row.name, active: true }] : [];
    if (path === managedPath) return [row];
    throw new Error("Unexpected path " + path);
  });
  jest.mocked(api.put).mockImplementationOnce(async () => {
    row = { ...row, name: "Paging", version: 1 };
    throw new ApiError("STALE", "Chủ đề đã thay đổi", 412);
  }).mockImplementationOnce(async () => {
    row = { ...row, name: "Pages", active: false, version: 2 };
    return row;
  });
  await renderScreens();
  await waitFor(() => expect(button("Chỉnh sửa")).toBeDefined());
  await act(async () => button("Chỉnh sửa")!.props.onPress());
  await act(async () => field()!.props.onChangeText("My draft"));
  await act(async () => button("Lưu chủ đề")!.props.onPress());
  await waitFor(() => expect(button("Dùng phiên bản mới nhất")?.props.disabled).toBe(false));
  expect(field()!.props.value).toBe("My draft");
  expect(button("Lưu chủ đề")!.props.disabled).toBe(true);
  expect(api.put).toHaveBeenCalledTimes(1);
  expect(api.put).toHaveBeenCalledWith(managedPath + "/9", { name: "My draft", active: true, version: 0 }, { skipRefresh: true });
  await act(async () => button("Dùng phiên bản mới nhất")!.props.onPress());
  expect(field()!.props.value).toBe("My draft");
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);
  await act(async () => jest.mocked(Alert.alert).mock.lastCall?.[2]?.find(action => action.text === "Bỏ thay đổi")?.onPress?.());
  await waitFor(() => expect(field()?.props.value).toBe("Paging"));
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false);
  await act(async () => field()!.props.onChangeText("Pages"));
  await act(async () => root.container.queryAll(n => n.type === "Switch")[0]!.props.onValueChange(false));
  await act(async () => button("Lưu chủ đề")!.props.onPress());
  await waitFor(() => {
    expect(button("Chỉnh sửa")).toBeDefined();
    expect(root.container.queryAll(n => n.type === "Text" && n.children.includes("Môn này chưa có chủ đề đang dùng."))).toHaveLength(1);
  });
  expect(api.put).toHaveBeenLastCalledWith(managedPath + "/9", { name: "Pages", active: false, version: 1 }, { skipRefresh: true });
});

test("creating from an empty catalog adds the topic to both lists", async () => {
  const rows: { id: number; name: string; active: boolean; version: number }[] = [];
  jest.mocked(api.get).mockImplementation(async () => [...rows]);
  jest.mocked(api.post).mockImplementation(async () => {
    const created = { id: 7, name: "Queues", active: true, version: 0 };
    rows.push(created);
    return created;
  });
  await renderScreens();
  await waitFor(() => expect(button("Tạo chủ đề")).toBeDefined());
  await act(async () => button("Tạo chủ đề")!.props.onPress());
  await act(async () => field()!.props.onChangeText(" Queues "));
  await act(async () => button("Lưu chủ đề")!.props.onPress());
  await waitFor(() => expect(root.container.queryAll(n => n.type === "Text" && n.children.includes("Queues"))).toHaveLength(2));
  expect(api.post).toHaveBeenCalledWith(managedPath, { name: "Queues", active: true }, { skipRefresh: true });
});

test("students can read active topics and a management deep link sends no privileged request", async () => {
  useAuthStore.setState({ user: { ...account, role: "STUDENT" } });
  jest.mocked(api.get).mockResolvedValue([{ id: 1, name: "Active", active: true }, { id: 2, name: "Retired", active: false }]);
  await renderScreens();
  await waitFor(() => expect(root.container.queryAll(n => n.type === "Text" && n.children.includes("Active"))).toHaveLength(1));
  expect(button("Tạo chủ đề")).toBeUndefined();
  expect(root.container.queryAll(n => n.type === "Text" && n.children.includes("Retired"))).toHaveLength(0);
  await expect(getManagedTopics(11)).rejects.toThrow();
  await expect(saveTopic(11, { kind: "create", name: "Blocked" })).rejects.toThrow();
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(api.post).not.toHaveBeenCalled();
});

test("invalid IDs, topic names and versions are rejected before transport", async () => {
  await expect(getSubjectTopics(-1)).rejects.toThrow();
  await expect(saveTopic(11, { kind: "create", name: "  " })).rejects.toThrow();
  await expect(saveTopic(11, { kind: "create", name: "x".repeat(101) })).rejects.toThrow();
  await expect(saveTopic(11, { kind: "update", id: 7, name: "Queues", version: -1 })).rejects.toThrow();
  expect(api.get).not.toHaveBeenCalled();
  expect(api.put).not.toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
});

test("a question can keep, replace or remove its retired topic using the active catalog", async () => {
  jest.mocked(api.get).mockResolvedValue([{ id: 7, name: "Queues", active: true }]);
  const changed = jest.fn();
  function Editor() {
    const [value, setValue] = useState<number | undefined>(3);
    return <QuestionTopicPicker subjectId={11} value={value} savedName={value === 3 ? "Legacy" : undefined}
      disabled={false} onChange={id => { changed(id); setValue(id); }} />;
  }
  await act(async () => root.render(<QueryClientProvider client={client}><Editor /></QueryClientProvider>));
  await act(async () => button("Legacy")!.props.onPress());
  await waitFor(() => expect(button("Queues")).toBeDefined());
  expect(changed).not.toHaveBeenCalled();
  await act(async () => button("Queues")!.props.onPress());
  expect(changed).toHaveBeenLastCalledWith(7);
  await act(async () => button("Queues")!.props.onPress());
  await act(async () => button("Gỡ chủ đề")!.props.onPress());
  expect(changed).toHaveBeenLastCalledWith(undefined);
  expect(button("Chọn chủ đề")).toBeDefined();
});
