/** Display API timestamps in the device timezone, without exposing ISO/offset codes. */
export function formatDateTime(value?: string | null, timeZone?: string): string | null {
  if (!value?.trim()) return null;
  const text = value.trim();
  // Do not let Date.parse turn arbitrary labels or short numeric IDs into dates.
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() || Number(match[4] ?? 0) > 23 || Number(match[5] ?? 0) > 59 || Number(match[6] ?? 0) > 59) return null;
  if (match[4] == null) return `${match[3]}/${match[2]}/${match[1]}`;
  // Java timestamps may include micro/nanoseconds; normalize for native Date parsers.
  const date = new Date(text.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1")); if (!Number.isFinite(date.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...(timeZone ? { timeZone } : {}) }).formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? "";
    return `${part("day")}/${part("month")}/${part("year")} · ${part("hour")}:${part("minute")}`;
  } catch { return null; }
}

export function formatDate(value?: string | null, timeZone?: string): string | null {
  return formatDateTime(value, timeZone)?.split(" · ")[0] ?? null;
}

export function formatTime(value?: string | null, timeZone?: string): string | null {
  const formatted = formatDateTime(value, timeZone);
  return formatted?.split(" · ")[1] ?? null;
}
