jest.mock("react-native", () => ({ Alert: { alert: jest.fn() }, Text: "Text", View: "View" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {} }) }));
import { Alert } from "react-native";
import { activeStickyIndex } from "../src/components/StickyQuestionHeader";
import { questionStatusCounts, questionStatusLabels, rejectionLabels } from "../src/features/questionbank/submissions.model";
import { confirmAction } from "../src/utils/confirm";

const layouts = new Map([[0, { y: 100, height: 400 }], [1, { y: 520, height: 300 }], [2, { y: 840, height: 500 }]]);
const all = new Set([0, 1, 2]);

test("sticky heading belongs to the question being read and hands over to the next one", () => {
  expect(activeStickyIndex(layouts, 0, all)).toBeNull(); // first heading still on screen
  expect(activeStickyIndex(layouts, 150, all)).toBeNull(); // heading only partly scrolled away
  expect(activeStickyIndex(layouts, 300, all)).toBe(0);
  expect(activeStickyIndex(layouts, 480, all)).toBeNull(); // bar leaves before card 2 reaches the top
  expect(activeStickyIndex(layouts, 650, all)).toBe(1);
  expect(activeStickyIndex(layouts, 1000, all)).toBe(2);
  expect(activeStickyIndex(layouts, 2000, all)).toBeNull(); // past the last question
});

test("filtered-out questions never stick", () => {
  expect(activeStickyIndex(layouts, 650, new Set([0, 2]))).toBeNull();
});

test("status counts come from the per-question statuses the backend returns", () => {
  const counts = questionStatusCounts([{ status: "APPROVED" }, { status: "REJECTED" }, { status: "PENDING" }, { status: "APPROVED" }, { status: null }]);
  expect(counts).toEqual({ total: 5, PENDING: 1, APPROVED: 2, REJECTED: 1 });
  expect(questionStatusLabels).toEqual({ PENDING: "Chờ duyệt", APPROVED: "Đã duyệt", REJECTED: "Bị từ chối" });
  expect(rejectionLabels.AUTO_REJECTED_ON_COMPLETION).toBe("Tự động từ chối khi chốt phiên");
});

test("confirmAction runs the action only after the user confirms", () => {
  const action = jest.fn();
  confirmAction("Hủy phiên tải video?", "Phần đã tải sẽ bị bỏ.", "Hủy phiên", action);
  expect(action).not.toHaveBeenCalled();
  const buttons = jest.mocked(Alert.alert).mock.calls[0]![2]!;
  buttons.find(b => b.style === "cancel")!.onPress?.();
  expect(action).not.toHaveBeenCalled();
  buttons.find(b => b.text === "Hủy phiên")!.onPress!();
  expect(action).toHaveBeenCalledTimes(1);
});

test("relative time reads like a social feed and falls back to the date after a week", () => {
  const { formatRelativeTime } = jest.requireActual("../src/utils/date-time") as typeof import("../src/utils/date-time");
  const now = new Date("2026-12-11T12:00:00").getTime();
  expect(formatRelativeTime("2026-12-11T11:59:40", now)).toBe("Vừa xong");
  expect(formatRelativeTime("2026-12-11T11:45:00", now)).toBe("15 phút");
  expect(formatRelativeTime("2026-12-11T07:00:00", now)).toBe("5 giờ");
  expect(formatRelativeTime("2026-12-10T08:30:00", now)).toBe("Hôm qua lúc 08:30");
  expect(formatRelativeTime("2026-12-07T08:30:00", now)).toBe("4 ngày");
  expect(formatRelativeTime("2026-11-20T08:30:00", now)).toBe("20/11/2026");
  expect(formatRelativeTime("2026-12-20T08:30:00", now)).toBe("20/12/2026 · 08:30"); // future: exact time
  expect(formatRelativeTime("not-a-date", now)).toBeNull();
});
