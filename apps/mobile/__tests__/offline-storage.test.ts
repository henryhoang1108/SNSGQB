jest.mock("@/features/questionbank/selection.store", () => ({ questionBankScope: () => "live:3:12" }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: { getState: () => ({ user: { userId: 12 } }), subscribe: jest.fn() } }));
import { QueryClient } from "@tanstack/react-query";
import { queryClient } from "@/api/query-client";
import { keepQuery, restoreCache, snapshotCache, swapScope, SCOPE_TOKEN } from "@/offline/storage";
import { pendingAnswers } from "@/offline/drafts";
import { savedLabel } from "@/components/OfflineBanner";

jest.mock("@/components/design", () => ({ Icon: "Icon" }));

test("hidden-chat data never goes to disk; ordinary chats and feeds do", () => {
  const visible = new Set([5]);
  expect(keepQuery(["chat", "s", "hidden"], visible)).toBe(false);
  expect(keepQuery(["chat", "s", "vault-room", 9, 1], visible)).toBe(false);
  expect(keepQuery(["chat", "s", "messages", 9], visible)).toBe(false);
  expect(keepQuery(["chat", "s", "messages", 5], visible)).toBe(true);
  expect(keepQuery(["social", "s", "feed"], visible)).toBe(true);
});

test("a saved cache comes back under the new run's account scope", async () => {
  queryClient.clear();
  queryClient.setQueryData(["social", "live:1:12", "feed"], { items: [1, 2] });
  const json = snapshotCache("live:1:12")!;
  expect(json).toContain(SCOPE_TOKEN); expect(json).not.toContain("live:1:12");
  const AsyncStorage = jest.requireMock("@react-native-async-storage/async-storage");
  await AsyncStorage.setItem("sqb.offline.cache.12", `{"savedAt":1,"state":${json}}`);
  queryClient.clear();
  await restoreCache(12, "live:3:12");
  expect(queryClient.getQueryData(["social", "live:3:12", "feed"])).toEqual({ items: [1, 2] });
  expect(swapScope("a@@scope@@b", SCOPE_TOKEN, "x")).toBe("axb");
  expect(new QueryClient()).toBeDefined();
});

test("only answers still waiting for Nộp bài are kept as a practice draft", () => {
  expect(pendingAnswers({
    "1:1": { selected: ["A"] },
    "1:2": { selected: [] },
    "1:3": { selected: ["B"], blocked: "answered" },
    "1:4": { selected: ["C"], result: { is_correct: true } },
  })).toEqual({ "1:1": { selected: ["A"] } });
});

test("the offline banner says when the data was saved", () => {
  const now = new Date(2026, 11, 11, 15, 0).getTime();
  expect(savedLabel(new Date(2026, 11, 11, 9, 5).getTime(), now)).toBe("09:05");
  expect(savedLabel(new Date(2026, 11, 10, 14, 30).getTime(), now)).toBe("14:30 10/12");
});
