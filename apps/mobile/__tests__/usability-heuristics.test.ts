jest.unmock("@/store/undo.store");
import { flushUndo, scheduleUndoable, scheduleLocalUndo, undoPending, redoUndone, discardUndo, useUndoStore } from "@/store/undo.store";
import { createShakeDetector, SHAKE_G } from "@/features/help/shake";
import { helpTopics, searchHelp } from "@/features/help/content";
import { sortPeople } from "@/features/relationships/list.model";
import { formatBirthDate, parseBirthDate } from "@/utils/birth-date";
import { OFFLINE_MESSAGE, statusMessage } from "@/utils/errors";
import * as fs from "fs";
import * as path from "path";

const tick = () => new Promise(resolve => setImmediate(resolve));
beforeEach(() => { jest.useFakeTimers({ doNotFake: ["setImmediate", "nextTick"] }); discardUndo(); });
afterEach(() => jest.useRealTimers());

describe("undo (Nielsen 3: user control and freedom)", () => {
  test("the item hides at once and the request goes out only after the window", async () => {
    const commit = jest.fn(async () => true);
    scheduleUndoable({ key: "post:1", label: "Đã xóa bài viết", commit }, 5000);
    expect(useUndoStore.getState().hidden["post:1"]).toBe(true);
    jest.advanceTimersByTime(4999); expect(commit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1); expect(commit).toHaveBeenCalledTimes(1);
    await tick(); expect(useUndoStore.getState().hidden["post:1"]).toBeUndefined();
  });
  test("undo inside the window cancels the request and shows the item again", () => {
    const commit = jest.fn(async () => true), onUndo = jest.fn();
    scheduleUndoable({ key: "comment:2", label: "Đã xóa bình luận", commit, onUndo });
    expect(undoPending()).toBe(true);
    jest.advanceTimersByTime(10_000);
    expect(commit).not.toHaveBeenCalled(); expect(onUndo).toHaveBeenCalledTimes(1);
    expect(useUndoStore.getState().hidden["comment:2"]).toBeUndefined(); expect(undoPending()).toBe(false);
  });
  test("a second delete makes the first one final, and a failed request brings the item back", async () => {
    const first = jest.fn(async () => false), onFail = jest.fn(), second = jest.fn(async () => true);
    scheduleUndoable({ key: "message:3:ME", label: "Đã ẩn tin nhắn", commit: first, onFail });
    scheduleUndoable({ key: "conversation:4", label: "Đã ẩn hội thoại", commit: second });
    expect(first).toHaveBeenCalledTimes(1); expect(second).not.toHaveBeenCalled();
    await tick(); expect(onFail).toHaveBeenCalledTimes(1); expect(useUndoStore.getState().hidden["message:3:ME"]).toBeUndefined();
    expect(useUndoStore.getState().pending?.key).toBe("conversation:4");
    flushUndo(); expect(second).toHaveBeenCalledTimes(1);
  });
  test("signing out drops a pending delete without sending it", () => {
    const commit = jest.fn(async () => true);
    scheduleUndoable({ key: "post:5", label: "Đã xóa bài viết", commit });
    discardUndo(); jest.advanceTimersByTime(10_000);
    expect(commit).not.toHaveBeenCalled(); expect(useUndoStore.getState().hidden).toEqual({});
  });
});

describe("redo and local undo (Nielsen 3: undo and redo)", () => {
  test("after undo, Làm lại hides the item again and starts a new undo window", () => {
    const commit = jest.fn(async () => true);
    scheduleUndoable({ key: "post:7", label: "Đã xóa bài viết", commit });
    undoPending();
    expect(useUndoStore.getState().undone?.key).toBe("post:7"); expect(useUndoStore.getState().hidden["post:7"]).toBeUndefined();
    expect(redoUndone()).toBe(true);
    expect(useUndoStore.getState().undone).toBeNull(); expect(useUndoStore.getState().hidden["post:7"]).toBe(true);
    expect(useUndoStore.getState().pending?.key).toBe("post:7");
    jest.advanceTimersByTime(5000); expect(commit).toHaveBeenCalledTimes(1);
  });
  test("Làm lại is offered only for a short time and is dropped by a new action", () => {
    scheduleUndoable({ key: "comment:8", label: "Đã xóa bình luận", commit: async () => true });
    undoPending(); jest.advanceTimersByTime(5000);
    expect(useUndoStore.getState().undone).toBeNull(); expect(redoUndone()).toBe(false);
    scheduleUndoable({ key: "comment:9", label: "Đã xóa bình luận", commit: async () => true });
    undoPending();
    scheduleUndoable({ key: "comment:10", label: "Đã xóa bình luận", commit: async () => true });
    expect(useUndoStore.getState().undone).toBeNull();
  });
  test("removing a question from a draft can be undone and redone, with nothing sent", () => {
    let questions = ["A", "B", "C"];
    const removed = "B", index = 1;
    const drop = () => { questions = questions.filter(q => q !== removed); };
    drop();
    scheduleLocalUndo({ label: "Đã xóa câu 2", undo: () => { questions = [...questions.slice(0, index), removed, ...questions.slice(index)]; }, redo: drop });
    expect(questions).toEqual(["A", "C"]);
    undoPending(); expect(questions).toEqual(["A", "B", "C"]);
    redoUndone(); expect(questions).toEqual(["A", "C"]);
    jest.advanceTimersByTime(5000); expect(useUndoStore.getState().pending).toBeNull(); expect(questions).toEqual(["A", "C"]);
  });
});

describe("shake (undo / help)", () => {
  test("needs two strong spikes close together, then waits before firing again", () => {
    let now = 0; const detect = createShakeDetector(() => now);
    expect(detect(0, 0, 1)).toBe(false); // resting phone: 1 g
    expect(detect(SHAKE_G, 0.5, 0.5)).toBe(false);
    now = 300; expect(detect(-SHAKE_G, 0.5, 0.5)).toBe(true);
    now = 600; expect(detect(SHAKE_G, 1, 1)).toBe(false); now = 900; expect(detect(SHAKE_G, 1, 1)).toBe(false);
    now = 3000; expect(detect(SHAKE_G, 1, 1)).toBe(false); now = 4000; expect(detect(SHAKE_G, 1, 1)).toBe(false);
    now = 4200; expect(detect(SHAKE_G, 1, 1)).toBe(true);
  });
});

describe("help (Nielsen 10)", () => {
  test("every topic has answers and search ignores Vietnamese accents", () => {
    expect(helpTopics.length).toBeGreaterThanOrEqual(10);
    for (const t of helpTopics) expect(t.items.length).toBeGreaterThan(0);
    const found = searchHelp("hoan tac").flatMap(t => t.items.map(i => i.q));
    expect(found.some(q => q.includes("xóa"))).toBe(true);
    expect(searchHelp("zzzz-không-có")).toEqual([]);
  });
});

describe("people order (Nielsen 2)", () => {
  test("Tên A–Z follows Vietnamese order; Mới nhất keeps the server order", () => {
    const rows = [{ n: "Đặng Văn B" }, { n: "An Thị C" }, { n: null }, { n: "Ánh Hồng" }, { n: "Bùi Long" }];
    expect(sortPeople(rows, "name", r => r.n).map(r => r.n)).toEqual(["An Thị C", "Ánh Hồng", "Bùi Long", "Đặng Văn B", null]);
    expect(sortPeople(rows, "recent", r => r.n)).toBe(rows);
  });
});

describe("birth date wheel (Nielsen 5)", () => {
  test("only real dates are accepted", () => {
    expect(parseBirthDate("25/08/2004")).toEqual(new Date(2004, 7, 25));
    expect(parseBirthDate("31/02/2004")).toBeNull(); expect(parseBirthDate("39/07/2004")).toBeNull(); expect(parseBirthDate("")).toBeNull();
    expect(formatBirthDate(new Date(2004, 0, 5))).toBe("05/01/2004");
  });
});

describe("one no-network message (Nielsen 4)", () => {
  test("the API client and error mapper use the same sentence", () => {
    expect(statusMessage({ code: "NETWORK", status: 0, message: "" })).toBe(OFFLINE_MESSAGE);
    expect(statusMessage({ code: "TIMEOUT", status: 0, message: "" })).toBe(OFFLINE_MESSAGE);
  });
  test("no screen uses an older wording for the same situation", () => {
    const files: string[] = [];
    const walk = (dir: string) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(p)) files.push(p); } };
    walk(path.join(__dirname, "../src"));
    const old = /"(Cần kết nối mạng để|Kết nối mạng để|Không kết nối được\.|Không thể kết nối máy chủ|Đang mất mạng)/;
    expect(files.filter(f => old.test(fs.readFileSync(f, "utf8"))).map(f => path.relative(path.join(__dirname, ".."), f))).toEqual([]);
  });
});
