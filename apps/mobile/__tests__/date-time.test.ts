import { formatDate, formatDateTime } from "../src/utils/date-time";

test("the calendar date follows the display timezone across midnight", () => {
  const timestamp = "2026-12-01T17:03:00Z";
  expect(formatDate(timestamp, "Asia/Ho_Chi_Minh")).toBe("02/12/2026");
  expect(formatDate(timestamp, "UTC")).toBe("01/12/2026");
  expect(formatDate("invalid")).toBeNull();
});

test.each([
  ["2026-11-11T01:05:06.123Z", "11/11/2026 · 08:05"],
  ["2026-11-11T18:30:59+07:00", "11/11/2026 · 18:30"],
  ["2026-11-10T20:15:00Z", "11/11/2026 · 03:15"],
  ["2026-11-10T17:00:00Z", "11/11/2026 · 00:00"],
])("API timestamp %s displays as date/time without ISO or offset codes", (value, expected) => {
  expect(formatDateTime(value, "Asia/Ho_Chi_Minh")).toBe(expected);
});

test("timezone-less API timestamps use the device clock and date-only input does not invent a time", () => {
  expect(formatDateTime("2026-11-11 18:30:00")).toBe("11/11/2026 · 18:30");
  expect(formatDateTime("2024-02-29", "America/New_York")).toBe("29/02/2024");
  expect(formatDateTime("2026-11-11T01:05:06.123456789Z", "Asia/Ho_Chi_Minh")).toBe("11/11/2026 · 08:05");
});

test.each([null, undefined, "", "  ", "garbage", "1728200000000", "2026-02-29T12:00:00Z", "2026-02-30", "2026-13-01", "2026-01-00", "2026-11-11T25:00:00Z", "2026-11-11T08:61:00Z"])("invalid or missing date %s is never rendered as raw technical text", value => {
  expect(formatDateTime(value)).toBeNull();
});
