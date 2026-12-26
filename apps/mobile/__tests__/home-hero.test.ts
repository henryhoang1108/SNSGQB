jest.mock("@/features/game/check-in", () => ({}));
jest.mock("@/features/game/results", () => ({}));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useIsFocused: () => true }));
import { greeting, shortcuts, weekStrip } from "../src/features/social/HomeHero";

test("greeting follows the time of day", () => {
  expect([7, 12, 16, 21].map(greeting)).toEqual(["Chào buổi sáng", "Chào buổi trưa", "Chào buổi chiều", "Chào buổi tối"]);
});

test("week strip marks exactly the streak days ending at the last check-in", () => {
  // 2026-12-11 is a Friday; a 3-day streak ending yesterday covers Tue–Thu.
  const days = weekStrip("2026-12-11", "2026-12-10", 3);
  expect(days.map(d => d.label)).toEqual(["T7", "CN", "T2", "T3", "T4", "T5", "T6"]);
  expect(days.map(d => d.done)).toEqual([false, false, false, true, true, true, false]);
  expect(days[6]).toMatchObject({ isToday: true, done: false });
  expect(weekStrip("2026-12-11", "2026-12-11", 10).every(d => d.done)).toBe(true);
  expect(weekStrip("2026-12-11", null, 0).some(d => d.done)).toBe(false);
});

test("shortcuts lead with each role's main task", () => {
  expect(shortcuts(false)[0]).toMatchObject({ title: "Đề xuất", route: "/question/classes" });
  expect(shortcuts(true).slice(0, 2).map(s => s.route)).toEqual(["/question/review", "/question/exams"]);
  expect(shortcuts(false).some(s => s.route === "/question/review")).toBe(false);
  expect(shortcuts(false).some(s => s.route === "/question/practice")).toBe(true);
  expect(shortcuts(true).some(s => s.route === "/question/practice")).toBe(false);
  expect(shortcuts(false).some(s => s.route === "/question/exams")).toBe(false);
  for (const route of ["/game", "/cosmetics/shop"]) { expect(shortcuts(true).some(s => s.route === route)).toBe(false); expect(shortcuts(false).some(s => s.route === route)).toBe(true); }
});
